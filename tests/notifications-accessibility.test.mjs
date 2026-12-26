import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');

test('Notifications preserves owner isolation and keyboard-accessible controls', () => {
  const page = read('pages/Notifications.jsx');

  assert.match(page, /<OwnedNotifications key=\{user\.id\} ownerId=\{user\.id\} \/>/);
  assert.match(page, /isRadarCacheOwner\(localStorage, ownerId\)/);
  assert.match(page, /monitoringStore\.markNotification\(item\.id, \{ read: true \}, ownerId\)/);
  assert.match(page, /monitoringStore\.markAllRead\(ownerId\)/);
  assert.match(page, /aria-label="Notification filters"/);
  assert.ok(page.includes('aria-labelledby={`notification-title-${item.id}`}'));
  assert.match(page, /safeMonitoringSourceUrl\(item\.sourceUrl\)/);
  assert.ok((page.match(/focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary/g) || []).length >= 5);
});
