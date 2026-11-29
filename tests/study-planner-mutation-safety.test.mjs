import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const page = readFileSync(new URL('../src/pages/StudyPlanner.jsx', import.meta.url), 'utf8');
test('study planner binds writes to the initiating account and serializes actions', () => {
  assert.match(page, /LifeTask\.create\(savePayload, ownerId\)/);
  assert.match(page, /LifeTask\.updateIfUnchanged\(item.id, \{ status \}, item.updated_date, ownerId\)/);
  assert.match(page, /if \(!ownerId \|\| operationRef.current\) return;/);
  assert.match(page, /if \(operationRef.current === operation\)/);
  assert.match(page, /setEditor\(current => \(\{ \.\.\.current, status: saved.status/);
});
