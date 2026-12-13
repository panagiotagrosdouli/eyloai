import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../src/pages/Settings.jsx', import.meta.url), 'utf8');
test('Settings uses a keyed owner, explicit account preference changes and guarded export', () => {
  assert.match(source, /<OwnedSettings key=\{user.id\} ownerId=\{user.id\}/);
  assert.match(source, /userId !== ownerId/);
  assert.match(source, /if \(pendingPreferences\)/);
  assert.match(source, /notificationPreferencesOwner.current !== ownerId/);
  assert.match(source, /expectedUserId: ownerId/);
  assert.match(source, /exportOperation.current !== operation/);
  assert.match(source, /disabled=\{notificationPreferencesLoading \|\| notificationSaving \|\| !notificationPreferencesReady\}/);
});


test('account preference writes are serialized and device exports omit account choices', () => {
  assert.match(source, /notificationPreferencesWrite.current = operation/);
  assert.match(source, /if \(!savePendingMonitoringNotificationPreferences\(localStorage, ownerId, notifications_by_type\)\)/);
  assert.match(source, /JSON.stringify\(confirmed\) !== JSON.stringify\(notifications_by_type\)/);
  assert.match(source, /preferences: selectDevicePreferences\(loadPreferences\(\),/);
});

test('workspace export is cancellable and checks owner throughout the export', () => {
  assert.match(source, /const operation = new AbortController\(\); exportOperation.current = operation/);
  assert.match(source, /exportOperation.current\?\.abort\(\); exportOperation.current = null/);
  assert.match(source, /client.auth.onAuthStateChange/);
  assert.match(source, /fetchPage: async \(table, page\) => \{\s*const current = await getUsableSession\(\{ required: true, expectedUserId: ownerId, signal \}\)/);
  assert.match(source, /signal.throwIfAborted\(\);\s*assertWorkspaceExportOwner\(userId, currentSession\?\.user\)/);
  assert.match(source, /subscription\?\.unsubscribe\(\)/);
  assert.match(source, /Cancel export/);
});
