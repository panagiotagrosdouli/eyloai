import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { requestResearchCompanion } from '../src/lib/research-companion-request.mjs';

function fixture(overrides = {}) {
  const calls = [];
  const controller = new AbortController();
  const options = {
    ownerId: 'owner-a', prompt: 'Paper metadata', signal: controller.signal,
    checkAvailability: async () => { calls.push('check'); return { ai: true }; },
    onAvailable: () => calls.push('available'),
    invoke: async args => { calls.push(args); return '  Research direction  '; },
    ...overrides,
  };
  return { options, calls, controller };
}

test('companion checks capability before invoking the owner-bound read-only client', async () => {
  const { options, calls } = fixture();
  assert.deepEqual(await requestResearchCompanion(options), { status: 'ready', guide: 'Research direction' });
  assert.deepEqual(calls, ['check', 'available', { prompt: options.prompt, signal: options.signal, expected_user_id: 'owner-a' }]);
});

test('unavailable or unverified deployment never invokes EYRA', async () => {
  for (const [checkAvailability, status] of [
    [async () => ({ ai: false }), 'unavailable'],
    [async () => ({ ai: 'true' }), 'unavailable'],
    [async () => { throw new Error('network'); }, 'unverified'],
  ]) {
    const { options, calls } = fixture({ checkAvailability });
    assert.deepEqual(await requestResearchCompanion(options), { status, guide: '' });
    assert.deepEqual(calls, []);
  }
});

test('missing owner and cancellation before the check perform no service requests', async () => {
  const missing = fixture({ ownerId: '' });
  await assert.rejects(requestResearchCompanion(missing.options), /authenticated/);
  assert.deepEqual(missing.calls, []);
  const cancelled = fixture();
  cancelled.controller.abort();
  await assert.rejects(requestResearchCompanion(cancelled.options), { name: 'AbortError' });
  assert.deepEqual(cancelled.calls, []);
});

test('cancellation during the capability check prevents invocation', async () => {
  const { options, calls, controller } = fixture();
  options.checkAvailability = async () => { controller.abort(); return { ai: true }; };
  await assert.rejects(requestResearchCompanion(options), { name: 'AbortError' });
  assert.deepEqual(calls, []);
});

test('cancelled response cannot become a guide even if the transport resolves', async () => {
  const { options, controller } = fixture();
  options.invoke = async () => { controller.abort(); return 'Late guide'; };
  await assert.rejects(requestResearchCompanion(options), { name: 'AbortError' });
});

test('empty, invalid and failed AI responses cannot become successful guides', async () => {
  for (const result of ['', '  ', { text: 'not the client contract' }, null]) {
    const { options } = fixture({ invoke: async () => result });
    await assert.rejects(requestResearchCompanion(options), /empty research companion/);
  }
  const { options } = fixture({ invoke: async () => { throw new Error('provider failed'); } });
  await assert.rejects(requestResearchCompanion(options), /provider failed/);
});

test('component scopes its request, exposes cancellation and retains timeout recovery', async () => {
  const source = await readFile(new URL('../src/components/eyra/EyraResearchCompanion.jsx', import.meta.url), 'utf8');
  assert.match(source, /key=\{JSON\.stringify\(\[ownerId, paper\.id/);
  assert.match(source, /useLayoutEffect\(\(\) => \(\) => \{/);
  assert.match(source, /currentRequest\.current = null;[\s\S]*controller\?\.abort\(\)/);
  assert.match(source, /checkAvailability: \(\) => getCapabilities\(\{ refresh: true \}\)/);
  assert.match(source, /promiseWithTimeout\(base44\.integrations\.Core\.InvokeLLM\(options\)/);
  assert.match(source, /15_000[\s\S]*controller\.abort\(\)/);
  assert.match(source, /role="alert"/);
  assert.match(source, /Cancel request/);
  assert.match(source, /aria-expanded=\{open\}/);
});
