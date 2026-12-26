import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../src/lib/second-brain.js', import.meta.url), 'utf8');

test('prompt-ready workspace context uses a verified owner for every collection', () => {
  assert.match(source, /getUsableSession\(\{ required: true, validate: true \}\)/);
  for (const entity of ['Project', 'SavedPaper', 'SavedResearcher', 'SavedOpportunity', 'SearchHistory', 'Idea', 'Note', 'LifeTask', 'FlashcardDeck']) {
    assert.match(source, new RegExp(`entities\\.${entity}\\.(?:list|filter)\\([\\s\\S]*ownerId\\)`));
  }
});
