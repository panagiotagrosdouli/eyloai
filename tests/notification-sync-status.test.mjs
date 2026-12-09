import test from 'node:test';
import assert from 'node:assert/strict';
import { notificationSyncMessage } from '../src/lib/notification-sync-status.mjs';

test('does not imply a save when the retry queue is clear', () => {
  assert.equal(notificationSyncMessage({ pending: 0, failed: false }), '');
});

test('reports pending notification writes without claiming they are saved remotely', () => {
  assert.equal(notificationSyncMessage({ pending: 2, failed: false }), 'Notification changes are queued on this device; remote persistence is not confirmed.');
});

test('distinguishes confirmed local queue entries with failed remote writes', () => {
  assert.equal(
    notificationSyncMessage({ pending: 2, failed: true, remoteFailed: true, localStorageAvailable: true }),
    'Some notification changes remain queued on this device after a failed remote save. Remote persistence is not confirmed.',
  );
});

test('does not imply local persistence when storage is unavailable or queue insertion failed', () => {
  assert.match(notificationSyncMessage({ localStorageAvailable: false }), /could not be confirmed as saved locally/);
  assert.match(notificationSyncMessage({ localQueueFailed: true }), /may be lost/);
});

test('reports failed remote synchronization while preserving the queued write', () => {
  assert.equal(
    notificationSyncMessage({ pending: 2, failed: true, remoteFailed: true, localStorageAvailable: true }),
    'Some notification changes remain queued on this device after a failed remote save. Remote persistence is not confirmed.',
  );
});

test('reports a local queue failure without claiming the change is saved', () => {
  assert.equal(
    notificationSyncMessage({ pending: 0, failed: true, localQueueFailed: true, localStorageAvailable: true }),
    'A notification change could not be confirmed as saved locally. It may be lost; review it before leaving this page.',
  );
});

test('treats malformed queue counts as empty', () => {
  for (const pending of [undefined, null, -1, 0.5, '2', Number.NaN]) {
    assert.equal(notificationSyncMessage({ pending, failed: false }), '');
  }
});

test('notifications view subscribes to and announces persistence state', async () => {
  const { readFile } = await import('node:fs/promises');
  const page = await readFile(new URL('../src/pages/Notifications.jsx', import.meta.url), 'utf8');
  assert.match(page, /notificationSyncMessage\(monitoringStore\.syncStatus\(\)\)/);
  assert.match(page, /role="status"/);
  assert.match(page, /aria-live="polite"/);
});


test('notifications bind rendered cache and mutations to the initiating owner', async () => {
  const { readFile } = await import('node:fs/promises');
  const page = await readFile(new URL('../src/pages/Notifications.jsx', import.meta.url), 'utf8');
  const service = await readFile(new URL('../src/lib/monitoring-service.js', import.meta.url), 'utf8');
  assert.match(page, /<OwnedNotifications key=\{user.id\} ownerId=\{user.id\}/);
  assert.match(page, /isRadarCacheOwner\(localStorage, ownerId\)/);
  assert.match(page, /monitoringStore.markAllRead\(ownerId\)/);
  assert.match(page, /monitoringStore.markNotification\(item.id, \{ dismissed: true, read: true \}, ownerId\)/);
  assert.match(service, /expectedOwnerId && !notificationCacheMatchesOwner\(expectedOwnerId\)/);
  assert.match(service, /const unread = items.filter\(item => !item.dismissed && !item.read\)/);
});


test('hydration coalesces per owner rather than sharing an earlier account request', async () => {
  const { readFile } = await import('node:fs/promises');
  const service = await readFile(new URL('../src/lib/monitoring-service.js', import.meta.url), 'utf8');
  assert.match(service, /const hydrationPromises = new Map\(\)/);
  assert.match(service, /ownerId !== expectedOwnerId \|\| !notificationCacheMatchesOwner\(ownerId\)/);
  assert.match(service, /hydrationPromises.get\(ownerId\) === task/);
});
