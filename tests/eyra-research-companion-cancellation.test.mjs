import test from 'node:test';
import assert from 'node:assert/strict';
import { requestResearchCompanion } from '../src/lib/research-companion-request.mjs';

// A non-cooperative transport must not keep the caller waiting after cancel.
async function settlesAfterCancel(stage) {
  const controller = new AbortController();
  let entered, finish;
  const started = new Promise(resolve => { entered = resolve; });
  const pending = new Promise(resolve => { finish = resolve; });
  let invocations = 0;
  const operation = requestResearchCompanion({
    ownerId: 'owner-a', prompt: 'Paper metadata', signal: controller.signal,
    checkAvailability: stage === 'availability' ? () => { entered(); return pending; } : async () => ({ ai: true }),
    invoke: () => { invocations++; entered(); return pending; },
  });
  const outcome = operation.then(() => 'resolved', error => error.name);
  await started;
  controller.abort();
  let timer;
  try {
    assert.equal(await Promise.race([outcome, new Promise(resolve => { timer = setTimeout(() => resolve('still waiting'), 50); })]), 'AbortError');
    assert.equal(invocations, stage === 'availability' ? 0 : 1);
  } finally {
    clearTimeout(timer);
    finish(stage === 'availability' ? { ai: true } : 'Late guide');
    await outcome;
  }
}

test('cancellation settles while an availability check ignores abort', async () => {
  await settlesAfterCancel('availability');
});
test('cancellation settles while an AI transport ignores abort', async () => {
  await settlesAfterCancel('invoke');
});
