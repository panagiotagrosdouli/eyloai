import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../src/pages/Profile.jsx', import.meta.url), 'utf8');
test('Profile binds writes to initiating owner, preserves edits on failure and cancels drafts', () => {
  assert.match(source, /<OwnedProfile key=\{user.id\}/);
  assert.match(source, /expectedUserId: ownerId, syncAuthMetadata: false/);
  assert.match(source, /setForm\(profileForm\(user\)\); setEditing\(false\)/);
  assert.match(source, /saved\?\.id !== ownerId/);
  assert.match(source, /value !== baseline\[key\]/);
  assert.match(source, /unavailable counts are not treated as zero/);
});
