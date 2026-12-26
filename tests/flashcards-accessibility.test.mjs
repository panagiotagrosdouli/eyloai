import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');

test('Flashcards preserve owner-bound state and keyboard-accessible workflows', () => {
  const page = read('pages/Flashcards.jsx');

  assert.match(page, /base44\.entities\.FlashcardDeck\.list\('-updated_date', 1000, ownerId\)/);
  assert.match(page, /base44\.entities\.FlashcardDeck\.updateIfUnchanged\(selected\.id, \{ cards \}, selected\.updated_date, ownerId\)/);
  assert.match(page, /base44\.entities\.FlashcardDeck\.delete\(selected\.id, ownerId\)/);
  assert.match(page, /aria-label="Flashcard review session"/);
  assert.match(page, /role="alert"/);
  assert.ok((page.match(/focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary/g) || []).length >= 15);
});
