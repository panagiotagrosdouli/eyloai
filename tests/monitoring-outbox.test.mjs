import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createMonitoringRetryScheduler } from '../src/lib/monitoring-retry.mjs';
import {
  enqueueMonitoringWrite,
  flushMonitoringWrites,
  MONITORING_OUTBOX_KEY,
  monitoringOutboxStatus,
  nextMonitoringRetryAt,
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

test('failed remote writes and their next retry are observable', async () => {
  const storage = storageMock();
  enqueueMonitoringWrite(storage, entry());
  const result = await flushMonitoringWrites({
    storage, ownerId: 'account-a',
    repositories: { notifications: { async create() { throw new Error('offline'); } } },
    isOwner: () => true, now: 10_000,
  });
  assert.deepEqual(result, { saved: 0, pending: 1 });
  const queued = pendingMonitoringWrites(storage, 'account-a')[0];
  assert.deepEqual(monitoringOutboxStatus(storage, 'account-a'), {
    available: true, pending: 1, remoteFailed: true,
  });
  assert.equal(nextMonitoringRetryAt(storage, 'account-a'), queued.retryAt);
});

test('a later write cannot overtake an earlier record write in backoff', async () => {
  const storage = storageMock();
  enqueueMonitoringWrite(storage, entry({ operationId: 'create-a' }));
  enqueueMonitoringWrite(storage, entry({ operationId: 'update-a', operation: 'update', patch: { read: true }, payload: undefined }));
  const calls = [];
  let createAttempts = 0;
  const repositories = { notifications: {
    async create() {
      calls.push('create');
      if (createAttempts++ === 0) throw new Error('temporary offline');
    },
    async update() { calls.push('update'); },
  } };
  const options = { storage, ownerId: 'account-a', repositories, isOwner: () => true, now: 20_000 };
  await flushMonitoringWrites(options);
  const retryAt = pendingMonitoringWrites(storage, 'account-a')[0].retryAt;
  await flushMonitoringWrites({ ...options, now: retryAt - 1 });
  assert.deepEqual(calls, ['create']);
  assert.equal(pendingMonitoringWrites(storage, 'account-a').length, 2);
  const retried = await flushMonitoringWrites({ ...options, now: retryAt });
  assert.deepEqual(calls, ['create', 'create', 'update']);
  assert.deepEqual(retried, { saved: 2, pending: 0 });
});

test('concurrent enqueue survives an in-flight repository write', async () => {
  const storage = storageMock();
  const first = entry({ operationId: 'in-flight' });
  const second = entry({ operationId: 'enqueued-during-flight', itemId: 'a51c0d2f-288a-47d0-b1e9-65f2134d540f' });
  enqueueMonitoringWrite(storage, first);
  let markStarted;
  let releaseCreate;
  const started = new Promise(resolve => { markStarted = resolve; });
  const createBlocked = new Promise(resolve => { releaseCreate = resolve; });
  const repositories = { notifications: { async create() { markStarted(); await createBlocked; } } };
  const flushing = flushMonitoringWrites({ storage, ownerId: 'account-a', repositories, isOwner: () => true, now: 30_000 });
  await started;
  enqueueMonitoringWrite(storage, second);
  releaseCreate();
  await flushing;
  assert.deepEqual(pendingMonitoringWrites(storage, 'account-a').map(item => item.operationId), [second.operationId]);
});

test('outbox status reports unavailable and corrupt local storage', () => {
  assert.deepEqual(monitoringOutboxStatus({ getItem() { throw new Error('denied'); } }, 'account-a'), {
    available: false, pending: 0, remoteFailed: false,
  });
  assert.deepEqual(monitoringOutboxStatus({ getItem() { return '{bad json'; } }, 'account-a'), {
    available: false, pending: 0, remoteFailed: false,
  });
});

test('dependent notification updates and deletes cannot overtake the deferred create', async () => {
  const storage = storageMock();
  const discoveryId = 'c61a01cc-a3c5-4fd9-901a-f0c7ef8483ef';
  enqueueMonitoringWrite(storage, entry({ operationId: 'dependency', bucket: 'discoveries', itemId: discoveryId }));
  enqueueMonitoringWrite(storage, entry({ operationId: 'notification', payload: { discoveryId, read: false } }));
  enqueueMonitoringWrite(storage, entry({ operationId: 'read', operation: 'update', patch: { read: true }, payload: undefined }));
  enqueueMonitoringWrite(storage, entry({ operationId: 'delete', operation: 'delete', payload: undefined }));
  let attempts = 0;
  const calls = [];
  const repositories = {
    discoveries: { async create() { calls.push('discovery'); if (attempts++ === 0) throw new Error('offline'); } },
    notifications: {
      async create() { calls.push('notification'); },
      async update() { calls.push('read'); },
      async delete() { calls.push('delete'); },
    },
  };
  const options = { storage, ownerId: 'account-a', repositories, isOwner: owner => owner === 'account-a', now: 10_000 };
  assert.deepEqual(await flushMonitoringWrites(options), { saved: 0, pending: 4 });
  assert.deepEqual(calls, ['discovery']);
  const retryAt = nextMonitoringRetryAt(storage, 'account-a');
  assert.deepEqual(await flushMonitoringWrites({ ...options, now: retryAt - 1 }), { saved: 0, pending: 4 });
  assert.deepEqual(calls, ['discovery']);
  assert.deepEqual(await flushMonitoringWrites({ ...options, now: retryAt }), { saved: 4, pending: 0 });
  assert.deepEqual(calls, ['discovery', 'discovery', 'notification', 'read', 'delete']);
});

test('slow rejected write keeps its retry timer and recovers with the same operation identity', async () => {
  const storage = storageMock();
  const original = entry({ operationId: 'slow-write' });
  enqueueMonitoringWrite(storage, original);
  let clock = 10_000;
  const calls = [];
  const repositories = { notifications: { async create(payload, owner) {
    calls.push([payload.id, owner]);
    if (calls.length === 1) {
      clock = 12_000;
      throw new Error('slow offline failure');
    }
    return payload;
  } } };
  const isOwner = owner => owner === 'account-a';
  const flush = () => flushMonitoringWrites({ storage, ownerId: 'account-a', repositories, isOwner, clock: () => clock });
  assert.deepEqual(await flush(), { saved: 0, pending: 1 });
  const queued = pendingMonitoringWrites(storage, 'account-a')[0];
  assert.equal(queued.operationId, original.operationId);
  assert.equal(queued.retryAt, 13_000);
  let timer;
  const scheduler = createMonitoringRetryScheduler({
    setTimer(callback, delay) { timer = { callback, delay }; return 1; },
    clearTimer() {}, flush, isOwner,
  });
  assert.equal(scheduler.schedule('account-a', nextMonitoringRetryAt(storage, 'account-a'), clock), true);
  assert.equal(timer.delay, 1000);
  clock += timer.delay;
  await timer.callback();
  assert.deepEqual(calls, [[original.itemId, 'account-a'], [original.itemId, 'account-a']]);
  assert.deepEqual(pendingMonitoringWrites(storage, 'account-a'), []);
});

test('retry deadline ignores blocked successors, dependent creates and invalid times', () => {
  const storage = storageMock();
  const discoveryId = 'c61a01cc-a3c5-4fd9-901a-f0c7ef8483ef';
  enqueueMonitoringWrite(storage, entry({ operationId: 'discovery', bucket: 'discoveries', itemId: discoveryId }));
  enqueueMonitoringWrite(storage, entry({ operationId: 'notification', payload: { discoveryId } }));
  enqueueMonitoringWrite(storage, entry({ operationId: 'update', operation: 'update', patch: { read: true } }));
  enqueueMonitoringWrite(storage, entry({ operationId: 'invalid-time', itemId: 'a51c0d2f-288a-47d0-b1e9-65f2134d540f' }));
  const queue = JSON.parse(storage.getItem(MONITORING_OUTBOX_KEY));
  for (const item of queue) {
    item.attempts = 1;
    item.retryAt = item.operationId === 'discovery' ? 20_000 : item.operationId === 'invalid-time' ? 'Infinity' : 10_000;
  }
  storage.setItem(MONITORING_OUTBOX_KEY, JSON.stringify(queue));
  assert.equal(nextMonitoringRetryAt(storage, 'account-a'), 20_000);
  assert.equal(nextMonitoringRetryAt(storage, 'account-b'), null);
});

test('enqueue preserves an unreadable or malformed existing outbox instead of replacing it', () => {
  for (const raw of ['{broken json', '', '{}', '[{"ownerId":"account-a"}]']) {
    const storage = storageMock();
    storage.setItem(MONITORING_OUTBOX_KEY, raw);
    assert.throws(() => enqueueMonitoringWrite(storage, entry()));
    assert.equal(storage.getItem(MONITORING_OUTBOX_KEY), raw);
    assert.equal(monitoringOutboxStatus(storage, 'account-a').available, false);
  }
  let writes = 0;
  const denied = {
    getItem() { throw new Error('storage temporarily unreadable'); },
    setItem() { writes += 1; },
  };
  assert.throws(() => enqueueMonitoringWrite(denied, entry()), /temporarily unreadable/);
  assert.equal(writes, 0);
});

test('flush does not send records from a malformed queue or overwrite its bytes', async () => {
  const storage = storageMock();
  const raw = JSON.stringify([entry(), { ownerId: 'account-b' }]);
  storage.setItem(MONITORING_OUTBOX_KEY, raw);
  let calls = 0;
  await assert.rejects(flushMonitoringWrites({
    storage, ownerId: 'account-a', isOwner: () => true,
    repositories: { notifications: { async create() { calls += 1; } } },
  }), /queue is invalid/);
  assert.equal(calls, 0);
  assert.equal(storage.getItem(MONITORING_OUTBOX_KEY), raw);
});

test('flush preserves queue bytes if storage becomes unreadable during a remote write', async () => {
  const backing = storageMock();
  enqueueMonitoringWrite(backing, entry());
  const original = backing.getItem(MONITORING_OUTBOX_KEY);
  let denied = false;
  let writes = 0;
  const storage = {
    getItem(key) {
      if (denied) throw new Error('storage temporarily unreadable');
      return backing.getItem(key);
    },
    setItem(key, value) { writes += 1; backing.setItem(key, value); },
  };
  await assert.rejects(flushMonitoringWrites({
    storage, ownerId: 'account-a', isOwner: () => true,
    repositories: { notifications: { async create() { denied = true; } } },
  }), /temporarily unreadable/);
  assert.equal(writes, 0);
  assert.equal(backing.getItem(MONITORING_OUTBOX_KEY), original);
});

test('a failed write does not block an independent record with the same UUID in another bucket', async () => {
  const storage = storageMock();
  const id = entry().itemId;
  enqueueMonitoringWrite(storage, entry({ operationId: 'watch-create', bucket: 'watchlists' }));
  enqueueMonitoringWrite(storage, entry({ operationId: 'watch-update', bucket: 'watchlists', operation: 'update', patch: { name: 'Updated' } }));
  enqueueMonitoringWrite(storage, entry({ operationId: 'notification-create', bucket: 'notifications' }));
  const calls = [];
  let watchAttempts = 0;
  const repositories = {
    watchlists: {
      async create(payload) {
        calls.push(['watch-create', payload.id]);
        if (watchAttempts++ === 0) throw new Error('watchlist unavailable');
      },
      async update(itemId) { calls.push(['watch-update', itemId]); },
    },
    notifications: { async create(payload) { calls.push(['notification-create', payload.id]); } },
  };
  const options = { storage, ownerId: 'account-a', repositories, isOwner: owner => owner === 'account-a', now: 10_000 };
  assert.deepEqual(await flushMonitoringWrites(options), { saved: 1, pending: 2 });
  assert.deepEqual(calls, [['watch-create', id], ['notification-create', id]]);
  assert.deepEqual(await flushMonitoringWrites({ ...options, now: 11_000 }), { saved: 2, pending: 0 });
  assert.deepEqual(calls, [['watch-create', id], ['notification-create', id], ['watch-create', id], ['watch-update', id]]);
});

test('retry selection treats records with the same UUID in different buckets independently', () => {
  const storage = storageMock();
  enqueueMonitoringWrite(storage, entry({ operationId: 'watch-create', bucket: 'watchlists' }));
  enqueueMonitoringWrite(storage, entry({ operationId: 'notification-create', bucket: 'notifications' }));
  const queue = JSON.parse(storage.getItem(MONITORING_OUTBOX_KEY));
  queue[0].attempts = 1;
  queue[0].retryAt = 30_000;
  queue[1].attempts = 1;
  queue[1].retryAt = 15_000;
  storage.setItem(MONITORING_OUTBOX_KEY, JSON.stringify(queue));
  assert.equal(nextMonitoringRetryAt(storage, 'account-a'), 15_000);
  assert.equal(nextMonitoringRetryAt(storage, 'account-b'), null);
});
