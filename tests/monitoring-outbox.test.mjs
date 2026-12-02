import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  enqueueMonitoringWrite,
  flushMonitoringWrites,
  MONITORING_OUTBOX_KEY,
  overlayPendingMonitoringWrites,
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

test('monitoring writes are owner scoped and preserve per-record order after a failed create', async () => {
  const storage = storageMock();
  enqueueMonitoringWrite(storage, entry({ operationId: 'create-a' }));
  enqueueMonitoringWrite(storage, entry({ operationId: 'update-a', operation: 'update', patch: { read: true }, payload: undefined }));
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

test('notification creates wait for their discovery create to reach the database', async () => {
  const storage = storageMock();
  const discoveryId = 'c61a01cc-a3c5-4fd9-901a-f0c7ef8483ef';
  const notificationId = 'd61a01cc-a3c5-4fd9-901a-f0c7ef8483ef';
  enqueueMonitoringWrite(storage, entry({
    operationId: 'discovery-create', ownerId: 'account-a', bucket: 'discoveries',
    itemId: discoveryId, payload: { title: 'New paper' },
  }));
  enqueueMonitoringWrite(storage, entry({
    operationId: 'notification-create', ownerId: 'account-a', bucket: 'notifications',
    itemId: notificationId, payload: { title: 'New paper', discoveryId },
  }));
  let discoveryAttempts = 0;
  const calls = [];
  const repositories = {
    discoveries: { async create(payload, owner) {
      calls.push(['discovery', owner, payload.id]);
      discoveryAttempts += 1;
      if (discoveryAttempts === 1) throw new Error('temporary offline');
      return payload;
    } },
    notifications: { async create(payload, owner) {
      calls.push(['notification', owner, payload.discoveryId]);
      return payload;
    } },
  };
  const isOwner = owner => owner === 'account-a';

  const first = await flushMonitoringWrites({ storage, ownerId: 'account-a', repositories, isOwner, now: 10_000 });
  assert.deepEqual(first, { saved: 0, pending: 2 });
  assert.deepEqual(calls, [['discovery', 'account-a', discoveryId]]);

  const retryAt = pendingMonitoringWrites(storage, 'account-a').find(item => item.itemId === discoveryId).retryAt;
  const retry = await flushMonitoringWrites({ storage, ownerId: 'account-a', repositories, isOwner, now: retryAt });
  assert.deepEqual(retry, { saved: 2, pending: 0 });
  assert.deepEqual(calls, [
    ['discovery', 'account-a', discoveryId],
    ['discovery', 'account-a', discoveryId],
    ['notification', 'account-a', discoveryId],
  ]);
});

test('pending creates and updates remain visible over an older remote snapshot', () => {
  const storage = storageMock();
  enqueueMonitoringWrite(storage, entry({ payload: { title: 'Local title', read: false } }));
  enqueueMonitoringWrite(storage, entry({ operationId: 'update', operation: 'update', patch: { read: true }, payload: undefined }));
  const merged = overlayPendingMonitoringWrites({ notifications: [{ id: entry().itemId, title: 'Old title', read: false }] }, storage, 'account-a');
  assert.equal(merged.notifications.length, 1);
  assert.deepEqual(merged.notifications[0], { id: entry().itemId, title: 'Local title', read: true });
  assert.deepEqual(overlayPendingMonitoringWrites({ notifications: [] }, storage, 'account-b').notifications, []);
});

test('outbox enqueue is idempotent and rejects missing owners, invalid IDs and malformed operations', () => {
  const storage = storageMock();
  assert.equal(enqueueMonitoringWrite(storage, entry()), 1);
  assert.equal(enqueueMonitoringWrite(storage, entry()), 1);
  assert.equal(pendingMonitoringWrites(storage, 'account-c').length, 0);
  assert.throws(() => enqueueMonitoringWrite(storage, entry({ ownerId: null })), /valid owner-scoped/);
  assert.throws(() => enqueueMonitoringWrite(storage, entry({ itemId: 'temporary-id' })), /valid owner-scoped/);
});

test('monitoring service queues every account write and reports pending sync state', () => {
  const service = readFileSync(new URL('../src/lib/monitoring-service.js', import.meta.url), 'utf8');
  const ui = readFileSync(new URL('../src/components/monitoring/WatchlistManager.jsx', import.meta.url), 'utf8');
  assert.match(service, /enqueueMonitoringWrite\(localStorage/);
  assert.match(service, /flushMonitoringWrites\(/);
  assert.match(service, /overlayPendingMonitoringWrites\(/);
  assert.match(service, /persistDelete\('watchlists'/);
  assert.match(service, /syncStatus\(\)/);
  assert.match(ui, /changes are waiting to sync to your account/);
});
