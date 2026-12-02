import test from 'node:test';
import assert from 'node:assert/strict';
import { createMonitoringRetryScheduler } from '../src/lib/monitoring-retry.mjs';

function schedulerHarness() {
  const timers = new Map();
  const cleared = [];
  const calls = [];
  let nextId = 0;
  let currentOwner = 'account-a';
  const scheduler = createMonitoringRetryScheduler({
    setTimer(callback, delay) {
      const id = ++nextId;
      timers.set(id, { callback, delay });
      return id;
    },
    clearTimer(id) { cleared.push(id); timers.delete(id); },
    async flush(ownerId) { calls.push(ownerId); },
    isOwner(ownerId) { return currentOwner === ownerId; },
  });
  return { scheduler, timers, cleared, calls, setOwner: value => { currentOwner = value; } };
}

test('retry scheduler waits for the backoff deadline and flushes only the owner queue', async () => {
  const h = schedulerHarness();
  assert.equal(h.scheduler.schedule('account-a', 5_000, 2_000), true);
  const scheduled = [...h.timers.values()][0];
  assert.equal(scheduled.delay, 3_000);
  await scheduled.callback();
  assert.deepEqual(h.calls, ['account-a']);
});

test('retry scheduler replaces an older timer for the same owner', () => {
  const h = schedulerHarness();
  h.scheduler.schedule('account-a', 5_000, 2_000);
  h.scheduler.schedule('account-a', 8_000, 2_000);
  assert.deepEqual(h.cleared, [1]);
  assert.equal(h.timers.size, 1);
  assert.equal([...h.timers.values()][0].delay, 6_000);
});

test('retry scheduler does not write after the account changes', async () => {
  const h = schedulerHarness();
  h.scheduler.schedule('account-a', 5_000, 2_000);
  h.setOwner('account-b');
  await [...h.timers.values()][0].callback();
  assert.deepEqual(h.calls, []);
});

test('retry scheduler rejects missing, invalid, and already-due deadlines', () => {
  const h = schedulerHarness();
  assert.equal(h.scheduler.schedule('', 5_000, 2_000), false);
  assert.equal(h.scheduler.schedule('account-a', Number.NaN, 2_000), false);
  assert.equal(h.scheduler.schedule('account-a', 2_000, 2_000), false);
  assert.equal(h.timers.size, 0);
});
