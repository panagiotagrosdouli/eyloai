import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = name => readFileSync(new URL('../src/pages/'+name+'.jsx', import.meta.url), 'utf8');
test('learning workspace account and request boundaries', () => {
  for (const name of ['Flashcards','StudyPlanner']) {
    const source = read(name);
    assert.ok(source.includes('key={user.id}'));
    assert.ok(source.includes('generation !== loadGeneration.current'));
    assert.ok(source.includes('ownerRef.current = null; loadGeneration.current += 1'));
  }
  const cards = read('Flashcards');
  assert.ok(cards.includes('FlashcardDeck.create(savePayload, ownerId)'));
  assert.ok(cards.includes('FlashcardDeck.delete(selected.id, ownerId)'));
  assert.ok(cards.includes('FlashcardDeck.updateIfUnchanged(selected.id, { cards }, selected.updated_date, ownerId)'));
  assert.ok(cards.includes('operationRef.current = true'));
});
test('study planner date refresh and notification filter semantics', () => {
  assert.ok(read('StudyPlanner').includes('[items, filter, today]'));
  assert.ok(read('Notifications').includes('aria-pressed={filter === option.id}'));
});
