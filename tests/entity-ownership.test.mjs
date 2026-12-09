import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/services/supabase-entities.js', import.meta.url), 'utf8');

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
  assert.match(create, /const stableId = \['projects', 'watchlists', 'monitoring_discoveries', 'notifications'\]/);
  assert.match(create, /insert\(\{ \.\.\.\(stableId \? \{ id: stableId \} : \{\}\), user_id: user\.id, \.\.\.write \}\)/);
  assert.match(create, /table === 'projects' && stableId[\s\S]*?eq\('user_id', user\.id\)[\s\S]*?isExactOwnerCreateReplay/);
  assert.match(create, /isExactOwnerCreateReplay\(existing, \{ ownerId: user\.id, stableId, data: write\.data \}\)/);
  assert.ok(create.indexOf("if (table === 'projects' && stableId)") < create.indexOf('await assertCreateAllowed(table, user)'),
    'an exact retry must return before plan limits are checked');
});

test('profile edits preserve custom canonical data and onboarding writes stay owner-bound', () => {
  const update = methodBody('async updateMe(patch, { expectedUserId', '\n  },\n};');
  assert.match(update, /select\('user_id,data'\)/);
  assert.match(update, /data: \{ \.\.\.existingData, \.\.\.next \}/);
  assert.match(update, /client\.auth\.updateUser\(\{ data: next \}\)/);
  assert.match(update, /expectedUserId && user\.id !== expectedUserId/);
  assert.match(update, /expectedUserId && current\.id !== expectedUserId/);
  assert.match(update, /authWrite = syncAuthMetadata\s*\?/);
  assert.doesNotMatch(update, /auth\.updateUser\(\{ data: profileRow\.data \}\)/);
});
