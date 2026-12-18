import test from 'node:test';
import assert from 'node:assert/strict';
import {
  enqueueMonitoringWrite, flushMonitoringWrites, MONITORING_OUTBOX_KEY,
  pendingMonitoringWrites,
} from '../src/lib/monitoring-outbox.mjs';

const entry = ownerId => ({
  ownerId, operationId: 'shared-operation', bucket: 'notifications',
  operation: 'create', itemId: 'f61a01cc-a3c5-4fd9-901a-f0c7ef8483ef',
  payload: { title: ownerId },
});

function storageMock(seed = []) {
  let raw = JSON.stringify(seed);
  return {
    getItem(key) { assert.equal(key, MONITORING_OUTBOX_KEY); return raw; },
    setItem(key, value) { assert.equal(key, MONITORING_OUTBOX_KEY); raw = value; },
  };
}

const queued = ownerId => ({ ...entry(ownerId), attempts: 0, retryAt: 0 });

function flush(storage, ownerId, create) {
  return flushMonitoringWrites({
    storage, ownerId, isOwner: candidate => candidate === ownerId,
    repositories: { notifications: { create } }, now: 10_000,
  });
}

test('operation idempotency is scoped to the owner', () => {
  const storage = storageMock();
  assert.equal(enqueueMonitoringWrite(storage, entry('account-a')), 1);
  assert.equal(enqueueMonitoringWrite(storage, entry('account-a')), 1);
  assert.equal(enqueueMonitoringWrite(storage, entry('account-b')), 2);
  assert.deepEqual(pendingMonitoringWrites(storage, 'account-b'), [queued('account-b')]);
});

test('successful flush removes only the matching owner operation', async () => {
  const storage = storageMock([queued('account-a'), queued('account-b')]);
  const calls = [];
  const create = async (payload, owner) => { calls.push([payload.title, owner]); };
  assert.deepEqual(await flush(storage, 'account-a', create), { saved: 1, pending: 0 });
  assert.deepEqual(pendingMonitoringWrites(storage, 'account-b'), [queued('account-b')]);
  assert.deepEqual(await flush(storage, 'account-b', create), { saved: 1, pending: 0 });
  assert.deepEqual(calls, [['account-a', 'account-a'], ['account-b', 'account-b']]);
});

test('failed flush changes retry metadata only for the matching owner operation', async () => {
  const storage = storageMock([queued('account-a'), queued('account-b')]);
  assert.deepEqual(await flush(storage, 'account-a', async () => {
    throw new Error('offline');
  }), { saved: 0, pending: 1 });
  assert.deepEqual(pendingMonitoringWrites(storage, 'account-a'), [
    { ...queued('account-a'), attempts: 1, retryAt: 11_000 },
  ]);
  assert.deepEqual(pendingMonitoringWrites(storage, 'account-b'), [queued('account-b')]);
});
