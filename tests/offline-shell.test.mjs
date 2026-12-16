import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareOfflineShell } from '../src/lib/offline-shell.mjs';

function fixture({ cached = true, state = 'activated', register, acknowledge = true, scriptURL = 'https://eylo.example/sw-offline.js' } = {}) {
  const events = [];
  const port1 = { onmessage: null, onmessageerror: null, close: () => events.push('close1') };
  const port2 = { close: () => events.push('close2') };
  const active = { state, scriptURL, postMessage(message, ports) {
    events.push(message);
    assert.deepEqual(ports, [port2]);
    if (acknowledge) queueMicrotask(() => port1.onmessage?.({ data: { cached } }));
  } };
  const registration = { active };
  const serviceWorker = { register: register || (async path => { assert.equal(path, '/sw-offline.js'); return registration; }), ready: Promise.resolve(registration) };
  return { events, serviceWorker, resourceUrls: ['https://eylo.example/assets/main.js'], createChannel: () => ({ port1, port2 }) };
}

test('requires a positive worker receipt and closes message ports', async () => {
  const f = fixture();
  await prepareOfflineShell(f);
  assert.deepEqual(f.events, [{ type: 'EYLO_CACHE_SHELL', urls: f.resourceUrls }, 'close1', 'close2']);
});
test('failed or missing receipts fail closed and release ports', async () => {
  for (const options of [{ cached: false }, { acknowledge: false }]) {
    const f = fixture(options);
    await assert.rejects(prepareOfflineShell({ ...f, timeoutMs: 20 }), /incomplete|timed out/);
    assert.deepEqual(f.events.slice(-2), ['close1', 'close2']);
  }
});
test('registration and activation share the timeout; no late request is sent', async () => {
  let complete;
  const f = fixture({ register: () => new Promise(resolve => { complete = resolve; }) });
  await assert.rejects(prepareOfflineShell({ ...f, timeoutMs: 20 }), /timed out/);
  complete({ active: { state: 'activated', scriptURL: 'https://eylo.example/sw-offline.js', postMessage: () => f.events.push('late') } });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(f.events, []);
  const waiting = fixture({ state: 'installing' });
  waiting.serviceWorker.ready = new Promise(() => {});
  await assert.rejects(prepareOfflineShell({ ...waiting, timeoutMs: 20 }), /timed out/);
  assert.deepEqual(waiting.events, []);
});
test('wrong worker or cancelled operation cannot send a cache request', async () => {
  const f = fixture({ scriptURL: 'https://eylo.example/sw-other.js' });
  await assert.rejects(prepareOfflineShell(f), /unavailable/);
  const c = fixture();
  await assert.rejects(prepareOfflineShell({ ...c, isCurrent: () => false }), /cancelled/);
  assert.deepEqual(c.events, []);
});
