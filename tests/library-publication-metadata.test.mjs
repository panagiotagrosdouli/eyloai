import test from 'node:test';
import assert from 'node:assert/strict';
import { saveScholarlyPaper } from '../src/lib/research-gap-literature-save.mjs';
test('new Library save preserves publication warnings and owner scope', async () => {
  const paper = { title:'Study', doi:'10.1234/example', is_retracted:true, year_conflict:true, publication_date_conflict:true, publication_date:'2024-01-01', publication_metadata_sources:[{provider:'Crossref',year:2024}] };
  const entities = { SavedPaper: { filter:async () => [], create:async (payload, owner) => { assert.equal(owner,'owner'); return payload; } } };
  const saved = await saveScholarlyPaper({entities,paper,expectedOwnerId:'owner'});
  for (const key of ['is_retracted','year_conflict','publication_date_conflict','publication_date','publication_metadata_sources']) assert.deepEqual(saved[key],paper[key]);
  assert.equal(saved.publication_status,'retracted');
});
