import test from 'node:test';
import assert from 'node:assert/strict';
import { notificationSyncMessage } from '../src/lib/notification-sync-status.mjs';

test('does not imply a save when the retry queue is clear', () => {
  assert.equal(notificationSyncMessage({ pending: 0, failed: false }), '');
});

test('reports pending notification writes without claiming they are saved remotely', () => {
  assert.equal(notificationSyncMessage({ pending: 2, failed: false }), 'Saving notification changes…');
});

test('reports failed synchronization while keeping queued changes recoverable', () => {
  assert.equal(
    notificationSyncMessage({ pending: 2, failed: true }),
    'Some notification changes are waiting to sync. They are queued on this device; synchronization has not completed.',
  );
});

test('reports a local queue failure without claiming remote success', () => {
  assert.equal(
    notificationSyncMessage({ pending: 0, failed: true }),
    'The latest notification change could not be queued for sync. Local storage may be unavailable; this change is not confirmed saved.',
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
