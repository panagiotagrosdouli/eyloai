import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewSynthesisReadiness,buildReadinessPrioritization,validateReadinessPriority} from '../src/lib/review-synthesis-readiness.mjs';
const protocol={version:1,question:'Private question',review_type:'systematic',search_databases:'Private search',search_strings:'Private query',inclusion_criteria:'Include',exclusion_criteria:'Exclude',screening:[
 {paper_id:'private-a',decision:'include',full_text_decision:'include',full_text_reason:'Private page'},
 {paper_id:'private-b',decision:'include'},
 {paper_id:'private-c',decision:'undecided'}
]};
const papers=protocol.screening.map(row=>({id:row.paper_id,title:'Private title'}));
test('readiness reports recorded coverage and retains scientific review tasks without disclosing source content',()=>{
 const ready=reviewSynthesisReadiness(protocol,papers);
 assert.equal(ready.available,true);
 assert.deepEqual(ready.counts,{recordedPublications:3,loadedWithoutScreening:0,titlePending:1,fullTextPending:1,fullTextNotRetrieved:0,fullTextIncluded:1,appraisedPublications:0,extractedPublications:0,resultRecords:0});
 assert.ok(ready.tasks.some(task=>task.id==='record_appraisal'));
 assert.ok(ready.tasks.some(task=>task.id==='check_study_identity'));
 const request=buildReadinessPrioritization(ready);
 assert.doesNotMatch(JSON.stringify(request),/Private|private-[abc]/);
 const reversed=ready.tasks.map(task=>task.id).reverse();
 assert.deepEqual(validateReadinessPriority(ready,{task_ids:reversed}).map(task=>task.id),reversed);
 for(const invalid of [{task_ids:reversed.slice(1)},{task_ids:reversed.map(()=>reversed[0])},{task_ids:[...reversed.slice(1),'invented']},{task_ids:reversed,conclusion:'Verified'}])assert.throws(()=>validateReadinessPriority(ready,invalid),/invalid task order/);
});
test('readiness withholds all counts on invalid or foreign records and never treats documentation as proof',()=>{
 for(const screening of [[...protocol.screening,protocol.screening[0]],[{...protocol.screening[0],paper_id:'foreign'}],[{...protocol.screening[0],full_text_reason:''}],Array(1)]){
  const ready=reviewSynthesisReadiness({...protocol,screening},papers);
  assert.equal(ready.available,false);
  assert.equal('counts' in ready,false);
  assert.throws(()=>buildReadinessPrioritization(ready),/No review tasks/);
 }
 const ready=reviewSynthesisReadiness({...protocol,screening:[]},papers);
 assert.equal(ready.counts.fullTextIncluded,0);
 assert.equal(ready.counts.loadedWithoutScreening,3);
 assert.deepEqual(ready.tasks.map(task=>task.id),['review_unscreened_library']);
 const empty=reviewSynthesisReadiness({...protocol,screening:[]},[]);
 assert.equal(empty.counts.loadedWithoutScreening,0);
 assert.equal(empty.tasks.length,0);
 assert.match(ready.limitation,/does not establish/);
});

test('loaded but unrecorded publications are distinct from undecided screening and never sent as identities',()=>{
 const ready=reviewSynthesisReadiness(protocol,[...papers,{id:'unrecorded-private',title:'Private extra'}]);
 assert.equal(ready.counts.loadedWithoutScreening,1);
 assert.equal(ready.counts.titlePending,1);
 assert.equal(ready.counts.recordedPublications,3);
 assert.equal(ready.counts.fullTextIncluded,1);
 assert.ok(ready.tasks.some(task=>task.id==='review_unscreened_library'));
 assert.doesNotMatch(JSON.stringify(buildReadinessPrioritization(ready)),/unrecorded-private|Private extra/);
 assert.match(ready.limitation,/not automatically review candidates/);
});
