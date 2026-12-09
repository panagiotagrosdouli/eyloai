import test from 'node:test';
import assert from 'node:assert/strict';
import { addPitchDeckSlide, duplicatePitchDeckSlide, editPitchDeckSlide, movePitchDeckSlide } from '../src/lib/pitch-deck-edit.mjs';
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

test('adding a slide creates editable uncited content and enforces the presentation limit', () => {
  const result = addPitchDeckSlide(deck, [{}]);
  assert.equal(result.slides.length, 11);
  assert.deepEqual(result.slides[10].evidence_ids, []);
  assert.equal(deck.slides.length, 10);
  assert.throws(() => addPitchDeckSlide({ slides: Array.from({ length: 30 }, () => ({ ...slide })) }), /one and thirty/);
});

test('duplicating retains citations and deep-copies mutable slide collections', () => {
  const result = duplicatePitchDeckSlide(deck, 0, [{}]);
  assert.equal(result.slides.length, 11);
  assert.equal(result.slides[1].title, 'Original (copy)');
  assert.deepEqual(result.slides[1].evidence_ids, ['P1']);
  assert.notEqual(result.slides[1].bullets, deck.slides[0].bullets);
  assert.equal(deck.slides.length, 10);
  assert.throws(() => duplicatePitchDeckSlide(deck, 20, [{}]), /valid slide/);
});

test('moving reorders slides while retaining each slide evidence and leaves boundaries safe', () => {
  const result = movePitchDeckSlide(deck, 0, 1, [{}]);
  assert.equal(result.slides[0], deck.slides[1]);
  assert.deepEqual(result.slides[1].evidence_ids, ['P1']);
  assert.equal(movePitchDeckSlide(deck, 0, -1), deck);
  assert.throws(() => movePitchDeckSlide(deck, 0, 2), /direction/);
});
