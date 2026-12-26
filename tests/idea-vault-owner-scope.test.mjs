import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../src/pages/IdeaVault.jsx', import.meta.url), 'utf8');

test('idea vault CRUD and analysis are owner-scoped', () => {
  assert.match(source, /getUsableSession\(\{ required: true, validate: true, expectedUserId: ownerId \}\)/);
  assert.match(source, /Idea\.list\('-created_date', 1000, ownerId\)/);
  assert.match(source, /Idea\.create\([\s\S]*\}, ownerId\)/);
  assert.match(source, /Idea\.update\(editingId, payload, ownerId\)/);
  assert.match(source, /Idea\.update\(idea\.id, \{ eyra_notes: result \}, ownerId\)/);
  assert.match(source, /Idea\.delete\(id, ownerId\)/);
});
