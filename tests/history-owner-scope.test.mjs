import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../src/pages/History.jsx', import.meta.url), 'utf8');

test('activity history reads and mutations are owner-scoped', () => {
  assert.match(source, /getUsableSession\(\{ required: true, validate: true, expectedUserId: ownerId \}\)/);
  assert.match(source, /SearchHistory\.list\('-created_date', 50, ownerId\)/);
  assert.match(source, /SavedPaper\.list\('-created_date', 20, ownerId\)/);
  assert.match(source, /SavedResearcher\.list\('-created_date', 20, ownerId\)/);
  assert.match(source, /SavedOpportunity\.list\('-created_date', 20, ownerId\)/);
  assert.match(source, /SearchHistory\.delete\(id, ownerId\)/);
  assert.match(source, /SearchHistory\.update\(search\.id, \{[\s\S]*\}, ownerId\)/);
});
