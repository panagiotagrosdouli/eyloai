import test from 'node:test';
import assert from 'node:assert/strict';
import {
  enqueueMonitoringWrite,
  flushMonitoringWrites,
  MONITORING_OUTBOX_KEY,
  pendingMonitoringWrites,
} from '../src/lib/monitoring-outbox.mjs';

function storageMock() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
  };
}

const entry = (overrides = {}) => ({
  operationId: 'op-1', ownerId: 'account-a', operation: 'create',
  bucket: 'notifications', itemId: 'f61a01cc-a3c5-4fd9-901a-f0c7ef8483ef',
  payload: { title: 'New paper', read: false }, ...overrides,
});

test('monitoring writes remain queued after a transient error and retry after backoff', async () => {
  const storage = storageMock();
  enqueueMonitoringWrite(storage, entry());
  let attempts = 0;
  const repositories = { notifications: { async create(payload, owner) {
    attempts += 1;
    assert.equal(owner, 'account-a');
    assert.equal(payload.id, entry().itemId);
    if (attempts === 1) throw new Error('temporary offline');
    return payload;
  } } };
  const isOwner = owner => owner === 'account-a';

  const first = await flushMonitoringWrites({ storage, ownerId: 'account-a', repositories, isOwner, now: 10_000 });
  assert.deepEqual(first, { saved: 0, pending: 1 });
  const savedJob = pendingMonitoringWrites(storage, 'account-a')[0];
  assert.equal(savedJob.attempts, 1);
  assert.ok(savedJob.retryAt > 10_000);

  const tooSoon = await flushMonitoringWrites({ storage, ownerId: 'account-a', repositories, isOwner, now: 10_500 });
  assert.deepEqual(tooSoon, { saved: 0, pending: 1 });
  const retry = await flushMonitoringWrites({ storage, ownerId: 'account-a', repositories, isOwner, now: savedJob.retryAt });
  assert.deepEqual(retry, { saved: 1, pending: 0 });
  assert.equal(attempts, 2);
  assert.deepEqual(JSON.parse(storage.getItem(MONITORING_OUTBOX_KEY)), []);
});

test('monitoring outbox never flushes another account and keeps per-record order', async () => {
  const storage = storageMock();
  enqueueMonitoringWrite(storage, entry({ operationId: 'create-a' }));
  enqueueMonitoringWrite(storage, entry({ operationId: 'update-a', operation: 'update', patch: { read: true } }));
  enqueueMonitoringWrite(storage, entry({ operationId: 'create-b', ownerId: 'account-b', itemId: 'a51c0d2f-288a-47d0-b1e9-65f2134d540f' }));
  const calls = [];
  const repositories = { notifications: {
    async create(payload, owner) { calls.push(['create', owner, payload.id]); throw new Error('hold this record'); },
    async update(id, patch, owner) { calls.push(['update', owner, id, patch.read]); },
  } };
  const result = await flushMonitoringWrites({
    storage, ownerId: 'account-a', repositories,
    isOwner: owner => owner === 'account-a', now: 20_000,
  });
  assert.deepEqual(result, { saved: 0, pending: 2 });
  assert.deepEqual(calls, [['create', 'account-a', entry().itemId]]);
  assert.equal(pendingMonitoringWrites(storage, 'account-b').length, 1);
});

test('monitoring outbox enqueue is idempotent and requires an owner and stable operation identity', () => {
  const storage = storageMock();
  assert.equal(enqueueMonitoringWrite(storage, entry()), 1);
  assert.equal(enqueueMonitoringWrite(storage, entry()), 1);
  assert.equal(pendingMonitoringWrites(storage, 'account-c').length, 0);
  assert.throws(() => enqueueMonitoringWrite(storage, entry({ ownerId: null })), /valid owner-scoped/);
});
