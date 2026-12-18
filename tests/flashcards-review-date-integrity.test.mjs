import test from 'node:test';
import assert from 'node:assert/strict';
import { dueFlashcards } from '../src/lib/flashcards-domain.mjs';
import { summarizeFlashcardWorkload } from '../src/lib/workload-overview.mjs';

const card = (id,due_date)=>({id,due_date});

test('review queue excludes malformed calendar dates and agrees with workload groups',()=>{
  const deck={id:'deck-a',cards:[
    card('new',null),card('empty',''),card('missing',undefined),
    card('yesterday','2026-02-27'),card('today','2026-02-28'),card('future','2026-03-01'),
    card('invalid-day','2025-02-29'),card('invalid-month','2025-00-01'),
    card('wrong-format','2026-2-1'),card('timestamp','2025-01-01T00:00:00Z'),
    card('zero',0),card('false',false),card('space',' '),
  ]};
  const day='2026-02-28';
  const queue=dueFlashcards(deck,day);
  assert.deepEqual(queue.map(row=>row.id),['new','empty','missing','yesterday','today']);
  const summary=summarizeFlashcardWorkload([deck],day);
  assert.equal(summary.invalid,7);
  assert.equal(queue.length,summary.unscheduled+summary.overdue+summary.today);
  assert.equal(deck.cards.length,13);
});
test('review queue respects valid leap days and year transitions',()=>{
  const deck={cards:[card('leap','2024-02-29'),card('march','2024-03-01'),card('next-year','2025-01-01')]};
  assert.deepEqual(dueFlashcards(deck,'2024-02-29').map(row=>row.id),['leap']);
  assert.deepEqual(dueFlashcards(deck,'2024-12-31').map(row=>row.id),['leap','march']);
  assert.deepEqual(dueFlashcards(deck,'2025-01-01').map(row=>row.id),['leap','march','next-year']);
});
test('invalid reference date never starts a review and malformed rows do not crash the queue',()=>{
  const deck={cards:[null,card('new',null),card('due','2026-02-28')]};
  for(const day of [null,'','2026-02-30','2026-2-28',0])assert.deepEqual(dueFlashcards(deck,day),[]);
  assert.deepEqual(dueFlashcards(deck,'2026-02-28').map(row=>row.id),['new','due']);
});
