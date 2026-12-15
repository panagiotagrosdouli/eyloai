import test from 'node:test';
import assert from 'node:assert/strict';
import {buildReviewResultMatrix,reviewResultMatrixCsv} from '../src/lib/literature-review-result-matrix.mjs';
const result={outcome:'Outcome A',timepoint:'12 weeks',comparison:'A vs B',reported_result:'Reported estimate, 1.2',source_location:'Table 2'};
const papers=[{id:'p1',title:'Publication 1',doi:'10.1234/one'},{id:'p2',title:'Publication 2'}];
const row={paper_id:'p1',decision:'include',full_text_decision:'include',full_text_reason:'Read full text',data_extraction:{study_design:'Trial',population:'Adults',results:[result,{...result,outcome:'Outcome B',source_location:'Table 3'}]}};
const pending={paper_id:'p2',decision:'include',full_text_decision:'include',full_text_reason:'Read'};
test('matrix keeps result-level provenance and distinguishes extraction coverage from publication counts',()=>{
 const matrix=buildReviewResultMatrix({screening:[row,pending]},papers);
 assert.equal(matrix.available,true);
 assert.equal(matrix.fullTextIncluded,2);
 assert.equal(matrix.publicationsWithExtraction,1);
 assert.equal(matrix.rows.length,2);
 assert.deepEqual(matrix.rows.map(r=>[r.paper_id,r.result_number,r.source_location]),[['p1',1,'Table 2'],['p1',2,'Table 3']]);
 assert.match(matrix.limitation,/No automatic effect-size calculation or pooling/);
 assert.match(reviewResultMatrixCsv(matrix),/"Reported estimate, 1.2"/);
});
test('matrix refuses invalid identities, incomplete or ineligible extraction and unsafe numeric interpretations',()=>{
 for(const protocol of [{screening:[row,row]},{screening:[{...row,paper_id:'foreign'}]},{screening:[{...row,full_text_decision:'exclude'}]},{screening:[{...row,data_extraction:{...row.data_extraction,results:[{...result,source_location:''}]}}]}]){
  const matrix=buildReviewResultMatrix(protocol,papers);
  assert.equal(matrix.available,false);
  assert.throws(()=>reviewResultMatrixCsv(matrix),/No valid/);
 }
 assert.equal(buildReviewResultMatrix({screening:[row]},[papers[0],papers[0]]).available,false);
 const modified={...row,data_extraction:{...row.data_extraction,results:[{...result,reported_result:'=1+1'}]}};
 const csv=reviewResultMatrixCsv(buildReviewResultMatrix({screening:[modified]},papers));
 assert.match(csv,/"'=1\+1"/);
});
