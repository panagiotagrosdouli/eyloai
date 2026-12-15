import test from 'node:test';
import assert from 'node:assert/strict';
import { editPitchDeckSlide } from '../src/lib/pitch-deck-edit.mjs';
const slide = {title:'Original',headline:'Hypothesis',bullets:['One','Two [P1]'],speaker_notes:'Review',evidence_ids:['P1']};
const deck = {slides:Array.from({length:10},()=>({...slide}))};
test('slide editing preserves source manifest, original deck and other slides', () => {
  const result = editPitchDeckSlide(deck, 0, {...slide,title:'Edited'}, [{}]);
  assert.equal(result.slides[0].title,'Edited');
  assert.equal(deck.slides[0].title,'Original');
  assert.equal(result.slides[1],deck.slides[1]);
  assert.deepEqual(result.slides[0].evidence_ids,['P1']);
});
test('slide editing rejects invented citations, invalid index and invalid bullets', () => {
  assert.throws(()=>editPitchDeckSlide(deck,0,{...slide,headline:'Unknown [P99]'},[{}]),/citation/);
  assert.throws(()=>editPitchDeckSlide(deck,10,slide,[{}]),/valid slide/);
  assert.throws(()=>editPitchDeckSlide(deck,0,{...slide,bullets:['']},[{}]),/two to five/);
});
