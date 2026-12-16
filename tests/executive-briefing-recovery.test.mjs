import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { recoverExecutiveBriefing } from '../src/lib/executive-briefing-recovery.mjs';

const ownerId = 'account-a';
const cached = { ownerId, savedAt: '2026-12-16T12:00:00Z', analysis: { weekly_focus: 'Local draft' } };
const note = { user_id: ownerId, kind: 'executive_briefing', briefing_payload: { generated_at: '2026-12-16T13:00:00Z', weekly_focus: 'Saved report' } };
const recover = (notes, cache = cached) => recoverExecutiveBriefing({ notes, cached: cache, ownerId });

test('confirmed durable report takes priority over an older private cache', () => {
  const result = recover([note]);
  assert.equal(result.briefing.weekly_focus, 'Saved report');
  assert.equal(result.noteState, 'saved');
  assert.equal(result.warning, '');
});

test('confirmed absence or older durable report allows the newer local draft to be saved', () => {
  for (const notes of [[], [{ ...note, briefing_payload: { ...note.briefing_payload, generated_at: '2026-12-16T11:00:00Z' } }]]) {
    const result = recover(notes);
    assert.equal(result.briefing.weekly_focus, 'Local draft');
    assert.equal(result.noteState, 'unsaved');
    assert.equal(result.warning, '');
  }
});

test('failed or unverified Notes reads recover only the owned draft and block duplicate save', () => {
  for (const notes of [null, {}, [note, note], [null], [{ ...note, user_id: 'account-b' }], [{ ...note, kind: 'other' }], [{ ...note, briefing_payload: { generated_at: null } }]]) {
    const result = recover(notes);
    assert.equal(result.briefing.weekly_focus, 'Local draft');
    assert.equal(result.noteState, 'uncertain');
    assert.match(result.warning, /could not be verified/);
  }
  assert.equal(recover(null, null).briefing, null);
  assert.equal(recover(null, null).noteState, 'uncertain');
});

test('foreign or invalid caches never replace an owned durable report', () => {
  for (const cache of [{ ...cached, ownerId: 'account-b' }, { ...cached, savedAt: 'invalid' }, { ...cached, analysis: [] }]) {
    assert.equal(recover([], cache).briefing, null);
    assert.equal(recover([note], cache).noteState, 'saved');
  }
});

test('page preserves canonical owner query and disables save when Notes receipt is uncertain', () => {
  const source = readFileSync(new URL('../src/pages/ExecutiveBriefing.jsx', import.meta.url), 'utf8');
  assert.match(source, /Note\.filter\(\{ kind: 'executive_briefing' \}.*ownerId\)/);
  assert.match(source, /recoverExecutiveBriefing\(\{ cached, notes, ownerId \}\)/);
  assert.match(source, /setNoteState\(recovered.noteState\)/);
  assert.match(source, /disabled=\{loading \|\| initializing \|\| noteState !== 'unsaved'\}/);
});
