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
  assert.match(source, /disabled=\{notificationPreferencesLoading \|\| !notificationPreferencesReady\}/);
});
