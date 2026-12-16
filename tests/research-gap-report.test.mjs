import test from 'node:test';
import assert from 'node:assert/strict';
import { validateGapReport, validatePaperComparison, validateGapSourceSet } from '../src/lib/research-gap-report.mjs';
import { saveResearchGapCandidate } from '../src/lib/research-gap-candidate-save.mjs';
const papers=[{id:'a',title:'A'},{id:'b',title:'B'}];
const gap={question:'Q',proposed_question:'Q2',explanation:'Limited evidence',counterevidence:'None apparent in sample',limitations:'Small selected sample',uncertainty:'Not exhaustive',methodology:'Proposed study',supporting_papers:['P1'],counterevidence_papers:[]};
test('candidate gap reports reject invented, duplicate or absent support and missing uncertainty',()=>{
  assert.deepEqual(validateGapReport({gaps:[gap]},papers),[gap]);
  for(const patch of [{supporting_papers:['P9']},{supporting_papers:[]},{counterevidence_papers:['P2','P2']},{uncertainty:''},{limitations:'x'.repeat(2001)},{supporting_papers:[1]}]) assert.throws(()=>validateGapReport({gaps:[{...gap,...patch}]},papers));
  assert.throws(()=>validateGapSourceSet([papers[0],papers[0]]),/distinct/);
  assert.throws(()=>validateGapSourceSet(Array.from({length:21},(_,i)=>({id:String(i)}))),/2 to 20/);
});
test('comparison requires six bounded text sections and valid source IDs',()=>{
  const report=Object.fromEntries(['research_objectives','methods_and_samples','findings','disagreements','limitations','synthesis'].map(k=>[k,'Limited evidence [P1]']));
  assert.deepEqual(validatePaperComparison(report,papers),report);
  assert.throws(()=>validatePaperComparison({...report,findings:'Invented [P9]'},papers),/invalid comparison/i);
  assert.throws(()=>validatePaperComparison({...report,synthesis:42},papers),/invalid comparison/i);
});
test('candidate persistence binds owner and checks exact receipt',async()=>{
  const row={id:'p',updated_date:'2026-12-13T10:00:00Z',gap_candidates:[]};
  const input={entities:{Project:{get:async(id,owner)=>{assert.equal(owner,'owner');return row},updateIfUnchanged:async(id,patch,version,owner)=>{assert.equal(owner,'owner');return {...row,...patch}}}},projectId:'p',expectedOwnerId:'owner',gap,selectedPapers:papers,recordedAt:'2026-12-13T10:00:00Z'};
  assert.deepEqual(await saveResearchGapCandidate(input),{status:'saved',count:1});
  input.entities.Project.updateIfUnchanged=async()=>row;
  await assert.rejects(()=>saveResearchGapCandidate(input),/not confirmed/);
});
test('candidate prose rejects unknown citation identifiers even with valid source arrays',()=>{
  const supported={...gap,explanation:'Limited evidence [P1]',counterevidence:'Contrary evidence [P2]',counterevidence_papers:['P2']};
  assert.deepEqual(validateGapReport({gaps:[supported]},papers),[supported]);
  for(const field of ['question','explanation','counterevidence','limitations','uncertainty','proposed_question','methodology']) {
    for(const citation of ['[P9]','[P0]','[R1]','[F1]']) assert.throws(()=>validateGapReport({gaps:[{...supported,[field]:'Unknown '+citation}]},papers),/source reference/);
  }
});

test('gap analysis refuses duplicate publication DOI aliases even with distinct saved row IDs', () => {
  const a = { id: 'a', doi: '10.1234/Fixture.A' };
  const b = { id: 'b', url: 'https://doi.org/10.1234/fixture.a' };
  assert.throws(() => validateGapSourceSet([a,b]), /same DOI/);
  assert.throws(() => validateGapReport({ gaps: [gap] }, [a,b]), /same DOI/);
  assert.throws(() => validatePaperComparison({}, [a,b]), /same DOI/);
  assert.throws(() => validateGapSourceSet([a,{ id:'b', source_id:'doi:10.1234/fixture.a' }]), /same DOI/);
  assert.throws(() => validateGapSourceSet([a,{ id:'b', DOI:'10.1234/FIXTURE.A' }]), /same DOI/);
  assert.throws(() => validateGapSourceSet([a,{ id:'b', doi:'10.1234/fixture.a', url:'https://doi.org/10.1234/different' }]), /conflicting recorded DOIs/);
});

test('same titles or different publication identifiers are not automatic study duplicates', () => {
  const title = 'Synthetic shared title';
  assert.doesNotThrow(() => validateGapSourceSet([
    { id:'preprint', title, doi:'10.48550/arxiv.2407.21348' },
    { id:'journal', title, doi:'10.1234/fixture' },
  ]));
  assert.doesNotThrow(() => validateGapSourceSet([{id:'a',title},{id:'b',title}]));
  assert.doesNotThrow(() => validateGapSourceSet([{id:'a',doi:'10.1234/x',source_id:'doi:10.1234/x',url:'https://doi.org/10.1234/x'},{id:'b'}]));
});

test('missing slots, padded IDs and duplicate saved IDs fail before analysis', () => {
  for (const records of [[{id:'a'}, , {id:'b'}], [{id:'a'},{id:' a '}], [{id:'a'},{id:'a'}], [{id:'a'},null]]) {
    assert.throws(() => validateGapSourceSet(records), /distinct saved publications/);
  }
});
