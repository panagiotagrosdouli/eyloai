import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../src/pages/Challenges.jsx', import.meta.url), 'utf8');

test('challenge library access is owner-scoped and receipt-checked', () => {
  assert.match(source, /getUsableSession\(\{ required: true, validate: true, expectedUserId: ownerId \}\)/);
  assert.match(source, /SavedOpportunity\.list\('-created_date', 999, ownerId\)/);
  assert.match(source, /SavedOpportunity\.create\([\s\S]*\}, ownerId\)/);
  assert.match(source, /Saved opportunity receipt could not be confirmed/);
  assert.match(source, /type="button" onClick=\{\(\) => void saveOpportunity\(c\)\}/);
});
