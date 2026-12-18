import test from 'node:test';
import assert from 'node:assert/strict';
import { loadExactFlashcardDeck, FLASHCARD_TARGET_ERROR } from '../src/lib/flashcards-domain.mjs';

const id = '12345678-1234-4234-8234-123456789abc';
const ownerId = 'account-a';
const deck = { id, title: 'Archived deck', cards: [], updated_date: '2026-12-16T00:00:00Z' };

test('flashcard deep link resolves exact record outside the list without listing or writing', async () => {
  const calls = [];
  const repository = {
    async get(...args) { calls.push(args); return deck; },
    async list() { assert.fail('Exact link must not depend on capped lists'); },
    async update() { assert.fail('Opening a link must not write'); },
  };
  assert.deepEqual(await loadExactFlashcardDeck({ repository, id, ownerId }), deck);
  assert.deepEqual(calls, [[id, ownerId]]);
});

test('flashcard deep link rejects invalid ID or missing owner before lookup', async () => {
  const repository = { async get() { assert.fail('Invalid target must not query repository'); } };
  for (const [target, owner] of [['invalid', ownerId], [id, ''], [id, null], [id, '  ']]) {
    await assert.rejects(loadExactFlashcardDeck({ repository, id: target, ownerId: owner }),
      { message: FLASHCARD_TARGET_ERROR });
  }
});

test('flashcard deep link rejects missing, mismatched, foreign or malformed records without exposing details', async () => {
  for (const value of [null, { ...deck, id: 'another-id' }, { ...deck, user_id: 'account-b' },
    { ...deck, cards: null }, { ...deck, updated_date: '' }]) {
    const repository = { async get() { return value; } };
    await assert.rejects(loadExactFlashcardDeck({ repository, id, ownerId }),
      { message: FLASHCARD_TARGET_ERROR });
  }
  const repository = { async get() { throw new Error('private upstream details'); } };
  await assert.rejects(loadExactFlashcardDeck({ repository, id, ownerId }),
    { message: FLASHCARD_TARGET_ERROR });
});
