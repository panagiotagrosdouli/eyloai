import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/services/supabase-entities.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');

function methodBody(start, end) {
  const a = source.indexOf(start);
  const b = source.indexOf(end, a + start.length);
  assert.ok(a !== -1 && b !== -1, `Cannot locate entity method boundary: ${start}`);
  return source.slice(a, b);
}

test('entity list and filter queries require the authenticated owner', () => {
  const list = methodBody('async list(', 'async filter(');
  const filter = methodBody('async filter(', 'async get(');
  for (const [name, body] of [['list', list], ['filter', filter]]) {
    assert.match(body, /await currentUser\(\)/, `${name} must authenticate`);
    assert.match(body, /\.eq\('user_id', user\.id\)/, `${name} must filter by owner`);
  }
});

test('entity read, update, and delete queries require the authenticated owner', () => {
  const get = methodBody('async get(', 'async create(');
  const update = methodBody('async update(', 'async delete(');
  const del = methodBody('async delete(', '\n  };');
  for (const [name, body] of [['get', get], ['update', update], ['delete', del]]) {
    assert.match(body, /await currentUser\(\)/, `${name} must authenticate`);
    assert.match(body, /\.eq\('user_id', user\.id\)/, `${name} must filter by owner`);
  }
  assert.match(del, /!data\?\.some\(row => row\.id === entityId\)/,
    'Deletion must fail if the database did not delete the requested record');
});

test('entity creation derives owner from validated session, not caller payload', () => {
  const create = methodBody('async create(', 'async update(');
  assert.match(create, /await currentUser\(\)/);
  assert.match(create, /expectedOwnerId && user\.id !== expectedOwnerId/);
  assert.match(create, /splitPayload\(payload\)/);
  assert.match(create, /const stableId = \['watchlists', 'monitoring_discoveries', 'notifications'\]/);
  assert.match(create, /insert\(\{ \.\.\.\(stableId \? \{ id: stableId \} : \{\}\), user_id: user\.id, \.\.\.write \}\)/);
  assert.match(create, /sameStoredEntityPayload\(existing\.data, write\.data\)/);
  assert.match(create, /payload\.id\.toLowerCase\(\)/);
  assert.match(create, /requireCreatedEntityRow\(data, user\.id, stableId\)/);
  assert.match(create, /requireCreatedEntityRow\(existing, user\.id, stableId\)/);
  assert.match(create, /await getUsableSession\(\{ required: true, validate: true, expectedUserId: user.id \}\);\s*const \{ data, error \} = await requireSupabase\(\)\.from\(table\)\s*\.insert/);
  assert.match(create, /requireCreatedEntityRow\(data, user\.id, stableId\);\s*await getUsableSession\(\{ required: true, validate: true, expectedUserId: user.id \}\)/);
});

test('profile edits preserve custom canonical data without copying it into auth metadata', () => {
  const update = methodBody('async updateMe(patch, { expectedUserId', '\n  },\n};');
  assert.match(update, /select\('user_id,data,updated_date'\)/);
  assert.match(update, /data: \{ \.\.\.existingData, \.\.\.next \}/);
  assert.match(update, /client\.auth\.updateUser\(\{ data: next \}\)/);
  assert.match(update, /expectedUserId && user\.id !== expectedUserId/);
  assert.match(update, /expectedUserId && current\.id !== expectedUserId/);
  assert.match(update, /syncAuthMetadata && !expectedUserId/);
  assert.doesNotMatch(update, /auth\.updateUser\(\{ data: profileRow\.data \}\)/);
});


test('owner-bound canonical profile writes compare the latest version and avoid replacing concurrent first saves', () => {
  const update = methodBody('async updateMe(patch, { expectedUserId', '\n  },\n};');
  assert.match(update, /pickProfileFields\(\{ \.\.\.current, \.\.\.existingData, \.\.\.patch \}\)/);
  assert.match(update, /\.eq\('user_id', user.id\)\.eq\('updated_date', version\)/);
  assert.match(update, /insert\(profileRow\)\.select\('user_id,data'\)/);
  assert.match(update, /profileWrite.data\?\.user_id !== expectedUserId/);
  assert.match(update, /if \(profileWrite.error\) throw workspaceDataError\(profileWrite.error\)/);
});
