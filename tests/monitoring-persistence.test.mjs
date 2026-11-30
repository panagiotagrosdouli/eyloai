import test from 'node:test';
import assert from 'node:assert/strict';
import { persistMonitoringRun, persistNotificationPatch } from '../src/lib/monitoring-persistence.mjs';

const candidate = (id, priority = 'HIGH') => ({
  id: 'temporary-' + id, externalId: id, source: 'OpenAlex', priority,
  title: 'Paper ' + id, priorityReason: 'High relevance', type: 'paper',
  sourceUrl: 'https://openalex.org/' + id, detectedAt: '2026-11-30T00:00:00Z',
});

test('monitoring persists discoveries first and links notifications to database IDs', async () => {
  const order = [];
  const result = await persistMonitoringRun({
    candidates: [candidate('W1'), candidate('W1')],
    discoveries: { async create(payload) { order.push('discovery'); return { id: 'persisted-W1', ...payload }; } },
    notifications: { async create(payload) { order.push('notification'); return { id: 'notification-1', ...payload }; } },
  });
  assert.deepEqual(order, ['discovery', 'notification']);
  assert.equal(result.discoveries.length, 1);
  assert.equal(result.notifications[0].discoveryId, 'persisted-W1');
});

test('monitoring retry fills an alert missing after a saved discovery and avoids existing alerts', async () => {
  let created = 0;
  const existingDiscoveries = [{ ...candidate('W2'), id: 'persisted-W2' }];
  const repository = { async create(payload) { created++; return { id: 'notification-W2', ...payload }; } };
  const recovered = await persistMonitoringRun({ discoveries: { async create() { throw new Error('unexpected discovery write'); } }, notifications: repository, candidates: [], existingDiscoveries });
  assert.equal(recovered.discoveries.length, 0);
  assert.equal(recovered.notifications[0].discoveryId, 'persisted-W2');
  const replay = await persistMonitoringRun({
    discoveries: { async create() { throw new Error('unexpected discovery write'); } }, notifications: repository, candidates: [], existingDiscoveries,
    existingNotifications: recovered.notifications,
  });
  assert.equal(replay.notifications.length, 0);
  assert.equal(created, 1);
});

test('monitoring persistence fails closed when either database write lacks a receipt', async () => {
  let notificationCalls = 0;
  await assert.rejects(persistMonitoringRun({
    candidates: [candidate('W3')],
    discoveries: { async create(payload) { return { ...payload }; } },
    notifications: { async create(payload) { notificationCalls++; return { id: 'n', ...payload }; } },
  }), /did not confirm the saved discovery/);
  assert.equal(notificationCalls, 0);

  const persisted = { ...candidate('W4'), id: 'persisted-W4' };
  await assert.rejects(persistMonitoringRun({
    candidates: [], existingDiscoveries: [persisted],
    discoveries: { async create() { throw new Error('unexpected discovery write'); } }, notifications: { async create() { throw new Error('database offline'); } },
  }), /database offline/);
});

test('notification changes require a valid owner-bound persistence receipt before cache updates', async () => {
  const notification = { id: '10000000-0000-4000-8000-000000000001', read: false };
  let owner = 'user-1';
  let request;
  const saved = await persistNotificationPatch({
    notification,
    patch: { read: true },
    ownerId: owner,
    currentOwnerId: () => owner,
    async update(id, patch, expectedOwnerId) {
      request = { id, patch, expectedOwnerId };
      return { ...notification, ...patch };
    },
  });
  assert.deepEqual(request, { id: notification.id, patch: { read: true }, expectedOwnerId: 'user-1' });
  assert.equal(saved.read, true);

  await assert.rejects(persistNotificationPatch({
    notification: { ...notification, id: 'temporary-id' }, patch: { dismissed: true },
    update: async () => { throw new Error('must not write'); }, ownerId: owner, currentOwnerId: () => owner,
  }), /access could not be verified/);
  await assert.rejects(persistNotificationPatch({
    notification, patch: { read: true }, update: async () => ({ ...notification, read: false }),
    ownerId: owner, currentOwnerId: () => owner,
  }), /did not confirm the saved notification update/);
  let ownerChecks = 0;
  await assert.rejects(persistNotificationPatch({
    notification, patch: { dismissed: true }, update: async (_id, patch) => ({ ...notification, ...patch }),
    ownerId: owner, currentOwnerId: () => ++ownerChecks === 1 ? owner : 'user-2',
  }), /account changed/);
});
