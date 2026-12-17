import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewSavedGapCandidate, removeSavedGapCandidate } from '../src/lib/gap-candidate-review.mjs';

const example = { question:'Does treatment transfer?', recorded_at:'2026-11-10T12:00:00Z',
  supporting_papers:[{paper_id:'paper-1',title:'Source A'}], counterevidence_papers:[], review_status:'candidate_needs_human_review' };

function fixture() {
  const project={id:'owner-project',user_id:'owner-a',updated_date:'2026-11-12T06:00:00Z',gap_candidates:[{...example}]};
  let writes=0;
  const entities={Project:{
    async get(id,ownerId){ assert.equal(id,project.id);assert.equal(ownerId,'owner-a');return project; },
    async updateIfUnchanged(id,patch,version,ownerId){assert.equal(ownerId,'owner-a');assert.equal(id,project.id);assert.equal(version,project.updated_date);writes++;project.gap_candidates=patch.gap_candidates;return {...project};},
  }};
  return {project,entities,getWrites:()=>writes};
}

test('human review persists evidence and rationale without rewriting its provenance', async () => {
  const {entities,project,getWrites}=fixture();
  const saved=await reviewSavedGapCandidate({entities,projectId:project.id,ownerId:'owner-a',index:0,
    expected:example,status:'needs_more_evidence',note:'We have not assessed evidence outside the sample.',
    reviewedAt:'2026-11-12T10:00:00Z'});
  assert.equal(saved.gap_candidates[0].review_status,'needs_more_evidence');
  assert.equal(saved.gap_candidates[0].reviewer_note,'We have not assessed evidence outside the sample.');
  assert.deepEqual(saved.gap_candidates[0].supporting_papers,example.supporting_papers);
  assert.equal(getWrites(),1);
});

test('substantive review decisions require a researcher-provided rationale', async () => {
  const {entities,project,getWrites}=fixture();
  await assert.rejects(()=>reviewSavedGapCandidate({entities,projectId:project.id,ownerId:'owner-a',index:0,expected:example,
    status:'selected_for_followup',note:' ',reviewedAt:'2026-11-12T10:00:00Z'}),/Document the reasoning/);
  await assert.rejects(()=>reviewSavedGapCandidate({entities,projectId:project.id,ownerId:'owner-a',index:0,expected:example,
    status:'verified_gap',note:'yes',reviewedAt:'2026-11-12T10:00:00Z'}),/Unsupported/);
  assert.equal(getWrites(),0);
});

test('stale index or changed candidate never updates the wrong research question', async () => {
  const {entities,project,getWrites}=fixture();
  await assert.rejects(()=>reviewSavedGapCandidate({entities,projectId:project.id,ownerId:'owner-a',index:0,
    expected:{question:'Another question',recorded_at:example.recorded_at},status:'needs_more_evidence',
    note:'Review pending',reviewedAt:'2026-11-12T10:00:00Z'}),/changed/);
  await assert.rejects(()=>removeSavedGapCandidate({entities,projectId:project.id,ownerId:'owner-a',index:4,expected:example}),/no longer exists/);
  assert.equal(getWrites(),0);
});

test('removal is explicit and scoped to project owner repository', async () => {
  const {entities,project,getWrites}=fixture();
  const result=await removeSavedGapCandidate({entities,projectId:project.id,ownerId:'owner-a',index:0,expected:example});
  assert.deepEqual(result.gap_candidates,[]);
  assert.equal(getWrites(),1);
});

test('missing project cannot be reviewed or deleted', async () => {
  const entities={Project:{async get(){return null;}}};
  await assert.rejects(()=>removeSavedGapCandidate({entities,projectId:'missing',ownerId:'owner-a',index:0,expected:example}),/not found/);
});

test('research reviews reject a missing or mismatched initiating owner before writing', async () => {
  const {entities,project,getWrites}=fixture();
  await assert.rejects(removeSavedGapCandidate({entities,projectId:project.id,ownerId:'',index:0,expected:example}),/owner is required/);
  project.user_id='owner-b';
  await assert.rejects(removeSavedGapCandidate({entities,projectId:project.id,ownerId:'owner-a',index:0,expected:example}),/not found/);
  assert.equal(getWrites(),0);
});

test('research review receipts reject changed evidence, wrong owner and unconfirmed deletion', async () => {
  for (const patch of [{user_id:'owner-b'}, {id:'wrong-project'}, {updated_date:'invalid'}, {gap_candidates:[]}]) {
    const {entities,project}=fixture();
    const update=entities.Project.updateIfUnchanged;
    entities.Project.updateIfUnchanged=async (...args)=>({...await update(...args),...patch});
    await assert.rejects(reviewSavedGapCandidate({entities,projectId:project.id,ownerId:'owner-a',index:0,expected:example,
      status:'needs_more_evidence',note:'More sources required',reviewedAt:'2026-11-12T10:00:00Z'}),/save could not be confirmed/);
  }
  const {entities,project}=fixture();
  entities.Project.updateIfUnchanged=async ()=>({...project});
  await assert.rejects(removeSavedGapCandidate({entities,projectId:project.id,ownerId:'owner-a',index:0,expected:example}),/save could not be confirmed/);
});

test('research review accepts equivalent JSONB with reordered object keys', async () => {
  const {entities,project}=fixture();
  const update=entities.Project.updateIfUnchanged;
  entities.Project.updateIfUnchanged=async (...args)=>{
    const saved=await update(...args);
    return {...saved,gap_candidates:saved.gap_candidates.map(candidate=>Object.fromEntries(Object.entries(candidate).reverse()))};
  };
  const saved=await reviewSavedGapCandidate({entities,projectId:project.id,ownerId:'owner-a',index:0,expected:example,
    status:'needs_more_evidence',note:'Review pending',reviewedAt:'2026-11-12T10:00:00Z'});
  assert.equal(saved.gap_candidates[0].review_status,'needs_more_evidence');
});


test('stale human decision or changed evidence cannot be overwritten or removed', async () => {
  for (const change of [
    { review_status: 'selected_for_followup', reviewer_note: 'New decision', reviewed_at: '2026-12-17T06:00:00Z' },
    { supporting_papers: [{paper_id:'paper-2',title:'New evidence'}] },
  ]) {
    const {entities,project,getWrites}=fixture();
    project.gap_candidates[0] = {...example,...change};
    const args = {entities, projectId:project.id, ownerId:'owner-a', index:0, expected:example};
    await assert.rejects(reviewSavedGapCandidate({...args,status:'needs_more_evidence',note:'Old view',reviewedAt:'2026-12-17T06:01:00Z'}),/changed/);
    await assert.rejects(removeSavedGapCandidate(args),/changed/);
    assert.equal(getWrites(),0);
  }
});

test('same candidate with reordered JSONB keys remains reviewable', async () => {
  const {entities,project,getWrites}=fixture();
  project.gap_candidates[0]=Object.fromEntries(Object.entries(example).reverse());
  const saved=await reviewSavedGapCandidate({entities,projectId:project.id,ownerId:'owner-a',index:0,expected:example,
    status:'needs_more_evidence',note:'Review pending',reviewedAt:'2026-12-17T06:01:00Z'});
  assert.equal(saved.gap_candidates[0].review_status,'needs_more_evidence');
  assert.equal(getWrites(),1);
});
