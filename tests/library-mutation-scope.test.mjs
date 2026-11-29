import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const library = readFileSync(new URL('../src/pages/Library.jsx', import.meta.url), 'utf8');
const repository = readFileSync(new URL('../src/services/supabase-entities.js', import.meta.url), 'utf8');
test('Library mutations bind the initiating account and discard stale scope results', () => {
  for (const entity of ['SavedPaper', 'SavedResearcher', 'SavedOpportunity']) {
    assert.ok(library.includes(entity + '.delete(id, owner)'));
  }
  assert.match(library, /project_title: project\?\.title \|\| '',\s*\}, owner\)/);
  assert.match(library, /if \(requestGenerationRef\.current !== generation\) return;\s*loadAll\(\)/);
  assert.match(repository, /async update\(entityId, patch, expectedOwnerId = null\)[\s\S]*?user\.id !== expectedOwnerId[\s\S]*?this\.get\(entityId, user\.id\)/);
});
