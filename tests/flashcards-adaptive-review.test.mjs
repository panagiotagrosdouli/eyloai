import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { dueFlashcards, gradeFlashcard, prioritizeDueCards, verifyFlashcardReview } from '../src/lib/flashcards-domain.mjs';
import { rowToEntity } from '../src/services/entity-serialization.js';

const fresh = () => ({ id: randomUUID(), front: 'Q', back: 'A' });
const today = '2026-12-21';

test('short reviews prioritize lapses, then scheduled work by date and ease, then unseen cards', () => {
  const lapse = gradeFlashcard(fresh(), 0, '2026-12-20');
  const older = gradeFlashcard(fresh(), 5, '2026-12-18');
  const easier = gradeFlashcard(fresh(), 5, '2026-12-20');
  const harder = gradeFlashcard(fresh(), 3, '2026-12-20');
  const future = gradeFlashcard(fresh(), 0, today);
  const unseen = Array.from({ length: 12 }, fresh);
  const cards = [...unseen, easier, older, harder, future, lapse];
  const due = dueFlashcards({ cards }, today);
  const expected = [lapse, older, harder, easier, ...unseen];
  assert.deepEqual(prioritizeDueCards(due, true), expected.slice(0, 10));
  assert.deepEqual(prioritizeDueCards(due), expected);
  assert.deepEqual(due.slice(0, 12), unseen);
});

test('confirmed review survives entity serialization and changes the next due queue', () => {
  const cards = [gradeFlashcard(fresh(), 0, today), fresh()];
  const saved = rowToEntity({ id: 'deck', user_id: 'owner', updated_date: today, data: JSON.parse(JSON.stringify({cards})) });
  verifyFlashcardReview(saved, 'owner', 'deck', cards);
  assert.deepEqual(prioritizeDueCards(dueFlashcards(saved, today)), [cards[1]]);
  assert.deepEqual(prioritizeDueCards(dueFlashcards(saved, '2026-12-22')), cards);
});

test('review does not advance on wrong owner, deck, dates, grades or missing sibling cards', () => {
  const cards = [gradeFlashcard(fresh(), 5, today), fresh()];
  const saved = { id: 'deck', user_id: 'owner', updated_date: today, cards };
  for (const patch of [{user_id:'foreign'}, {id:'other'}, {updated_date:''}, {cards:[cards[0]]},
    {cards:[{...cards[0], due_date:today}, cards[1]]}, {cards:[{...cards[0], repetitions:0}, cards[1]]}]) {
    assert.throws(() => verifyFlashcardReview({...saved, ...patch}, 'owner', 'deck', cards), /could not be confirmed/);
  }
});
