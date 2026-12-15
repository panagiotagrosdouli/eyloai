import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewScreeningFlow } from '../src/lib/literature-review-flow.mjs';

const screening = [
  {paper_id:'a',decision:'include',full_text_decision:'include',full_text_reason:'Methods read'},
  {paper_id:'b',decision:'include',full_text_decision:'exclude',full_text_reason:'Wrong design'},
  {paper_id:'c',decision:'include',full_text_decision:'not_retrieved',full_text_reason:'Unavailable'},
  {paper_id:'d',decision:'include'},
  {paper_id:'e',decision:'exclude',reason:'Wrong population'},
  {paper_id:'f',decision:'undecided'},
];
const ids=screening.map(row=>row.paper_id);
test('screening flow accounts for every recorded publication and separates retrieval from assessment',()=>{
  const result=reviewScreeningFlow({screening},ids);
  assert.equal(result.available,true);
  assert.deepEqual(result.counts,{recorded:6,titleIncluded:4,titleExcluded:1,titlePending:1,fullTextIncluded:1,fullTextExcluded:1,notRetrieved:1,fullTextPending:1});
  assert.deepEqual(result.fullTextExclusionReasons,[{reason:'Wrong design',count:1}]);
  assert.match(result.limitation,/unique study counts are not established/);
});
test('flow fails closed for ambiguous, unavailable or inconsistent records',()=>{
  for(const rows of [[...screening,screening[0]],[{...screening[0],paper_id:'foreign'}],[{...screening[0],full_text_reason:''}],[{...screening[4],full_text_decision:'include',full_text_reason:'Read'}],[{...screening[0],full_text_decision:'unknown'}],Array(2)]) {
    const result=reviewScreeningFlow({screening:rows},ids);
    assert.equal(result.available,false);
    assert.equal('counts' in result,false);
  }
  assert.equal(reviewScreeningFlow({screening:[]},[]).counts.recorded,0);
});
