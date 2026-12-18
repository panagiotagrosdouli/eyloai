import test from 'node:test';
import assert from 'node:assert/strict';
import { saveScholarlyPaper } from '../src/lib/research-gap-literature-save.mjs';
test('existing DOI match receives positive warnings only', async () => {
  const record = { id:'saved', doi:'10.1234/example', title:'Original', notes:'Keep', year_conflict:true };
  const entities = { SavedPaper: { filter:async () => [record], update:async (id,patch,owner) => { assert.equal(id,'saved'); assert.equal(owner,'owner'); assert.deepEqual(patch,{is_retracted:true,publication_status:'retracted'}); return {...record,...patch}; } } };
  const result = await saveScholarlyPaper({entities,paper:{title:'Study',doi:record.doi,is_retracted:true,year_conflict:false},expectedOwnerId:'owner'});
  assert.equal(result.notes,'Keep'); assert.equal(result.year_conflict,true);
});
