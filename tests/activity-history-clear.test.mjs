import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { clearOwnedActivityHistory } from '../src/lib/activity-history-clear.mjs';

test('clear never sends a deletion or publishes for missing or changed owner', async () => {
  for (const [expectedOwnerId, actual] of [[undefined, 'a'], ['', 'a'], ['a', 'b'], ['a', null]]) {
    let calls = 0;
    await assert.rejects(clearOwnedActivityHistory({
      expectedOwnerId, getCurrentUser: async () => ({ id: actual }),
      deleteForOwner: async () => { calls++; }, publish: () => { calls++; },
    }), { code: 'ENTITY_OWNER_CHANGED' });
    assert.equal(calls, 0);
  }
});

test('clear uses only confirmed owner and publishes only after successful deletion', async () => {
  const calls = [];
  const result = await clearOwnedActivityHistory({
    expectedOwnerId: 'owner-a', getCurrentUser: async () => ({ id: 'owner-a' }),
    deleteForOwner: async owner => { calls.push(['delete', owner]); },
    publish: owner => { calls.push(['publish', owner]); },
  });
  assert.deepEqual(result, { cleared: true });
  assert.deepEqual(calls, [['delete', 'owner-a'], ['publish', 'owner-a']]);
  let published = false;
  await assert.rejects(clearOwnedActivityHistory({
    expectedOwnerId: 'owner-a', getCurrentUser: async () => ({ id: 'owner-a' }),
    deleteForOwner: async () => { throw new Error('request failed'); },
    publish: () => { published = true; },
  }), /request failed/);
  assert.equal(published, false);
});

test('activity UI binds confirmation to owner, rejects overlapping operations and reloads after clear', () => {
  const page = readFileSync(new URL('../src/pages/ActivityHistory.jsx', import.meta.url), 'utf8');
  const repo = readFileSync(new URL('../src/services/supabase-entities.js', import.meta.url), 'utf8');
  assert.match(page, /<OwnedActivityHistory key=\{user.id\} ownerId=\{user.id\}/);
  assert.match(page, /const expectedOwnerId = owner.current;[\s\S]*window.confirm/);
  assert.match(page, /ActivityEvent\.clear\(expectedOwnerId\)/);
  assert.match(page, /epoch === loadEpoch.current/);
  assert.match(page, /receipt\?\.cleared !== true/);
  assert.match(page, /await load\(expectedOwnerId, operation\)/);
  assert.match(repo, /async clear\(expectedOwnerId\)[\s\S]*deleteForOwner: async ownerId =>[\s\S]*\.delete\(\)\.eq\('user_id', ownerId\)/);
});


test('confirmed clear cannot expose stale rows when refresh fails', () => {
  const page = readFileSync(new URL('../src/pages/ActivityHistory.jsx', import.meta.url), 'utf8');
  assert.match(page, /setItems\(\[\]\); setVerified\(false\);[\s\S]*await load\(expectedOwnerId, operation\)/);
  assert.match(page, /loadOperation.current \|\| loading \|\| !verified/);
  assert.match(page, /Current activity history is unavailable/);
  assert.match(page, /Showing the latest 200 activity records/);
});
