import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REPRODUCIBILITY_ITEMS, emptyReproducibilityReview, validateReproducibilityReview,
  reproducibilityDocumentationSummary, reproducibilityReviewSnapshot, verifyReproducibilitySave, reproducibilityFollowUps,
} from '../src/lib/reproducibility-review.mjs';

const entries = Object.fromEntries(REPRODUCIBILITY_ITEMS.map(([id]) => [
  id, { status: 'not_assessed', evidence: '' },
]));

test('human-authored review requires a materials reference', () => {
  const r = validateReproducibilityReview(emptyReproducibilityReview());
  assert.equal(r.ok, false);
  assert.match(r.errors.join(' '), /materials assessed/);
});

test('documented and not-applicable methods require human-provided source location or explanation', () => {
  const r = validateReproducibilityReview({
    manuscript_reference: 'Draft v2',
    entries: { research_question: { status: 'documented', evidence: '' }, ethics: { status: 'not_applicable', evidence: ' ' } },
  });
  assert.equal(r.ok, false);
  assert.match(r.errors.join(' '), /research_question/);
  assert.match(r.errors.join(' '), /ethics/);
});

test('no AI quality score or reproducibility verdict follows from documented sections', () => {
  const value = { manuscript_reference: 'OSF registered protocol', entries: {
    research_question: { status: 'documented', evidence: 'Methods §1' },
    analysis: { status: 'missing', evidence: 'No code described' },
    ethics: { status: 'not_applicable', evidence: 'Purely synthetic data' },
  } };
  const r = validateReproducibilityReview(value);
  assert.equal(r.ok, true);
  const summary = reproducibilityDocumentationSummary(r.value);
  assert.deepEqual(summary.counts, { not_assessed: 5, documented: 1, missing: 1, not_applicable: 1 });
  assert.match(summary.disclaimer, /not proof/);
  const snapshot = reproducibilityReviewSnapshot({ id: 'owner-project', title: 'My research' }, r.value, '2026-11-12T00:00:00Z');
  assert.equal(snapshot.project_id, 'owner-project');
  assert.equal(snapshot.review.entries.ethics.evidence, 'Purely synthetic data');
  assert.match(snapshot.limitation, /not been independently validated/);
});

test('unknown checklist fields and invalid status values are rejected instead of persisted', () => {
  const value = validateReproducibilityReview({
    manuscript_reference: 'My draft',
    entries: { invented: { status: 'documented', evidence: 'x' }, procedure: { status: 'proven', evidence: 'x' } },
  });
  assert.equal(value.ok, false);
  assert.match(value.errors.join(' '), /Unknown/);
  assert.match(value.errors.join(' '), /Invalid status/);
});

test('oversized and malformed checklist data is rejected instead of silently truncated', () => {
  const base = {manuscript_reference:'Study', version:1};
  for (const patch of [{version:2},{entries:[]},{entries:{ethics:null}},{entries:{ethics:{status:'',evidence:''}}},{scope_notes:'x'.repeat(2001)},{manuscript_reference:'x'.repeat(401)},{entries:{analysis:{status:'documented',evidence:'x'.repeat(1201)}}},{updated_at:'invalid'},{scope_notes:42}]) {
    assert.equal(validateReproducibilityReview({...base,...patch}).ok,false);
  }
  assert.equal(validateReproducibilityReview(base).ok,true);
});
test('checklist save receipts must match project identity, timestamp and submitted evidence', () => {
  const intended = validateReproducibilityReview({manuscript_reference:'Study',entries:{analysis:{status:'documented',evidence:'Protocol p. 3'}},updated_at:'2026-12-13T10:00:00Z'}).value;
  const saved = {id:'project-a',user_id:'owner-a',updated_date:'2026-12-13T10:00:01Z',reproducibility_review:intended};
  assert.deepEqual(verifyReproducibilitySave(saved,'project-a',intended,'owner-a'),intended);
  for(const bad of [{...saved,user_id:'owner-b'},{...saved,user_id:undefined},{...saved,id:'project-b'},{...saved,updated_date:null},{...saved,reproducibility_review:null},{...saved,reproducibility_review:{...intended,manuscript_reference:'Other'}}]) assert.throws(()=>verifyReproducibilitySave(bad,'project-a',intended,'owner-a'),/could not be verified/);
});

test('follow-ups exclude explained documented items but retain missing and unassessed methods', () => {
  const result = reproducibilityFollowUps({entries:{research_question:{status:'documented',evidence:'Protocol p. 1'}, ethics:{status:'not_applicable',evidence:'Synthetic data'}, analysis:{status:'missing'}, procedure:{status:'documented',evidence:' '}}});
  assert.equal(result.length,6);
  assert.equal(result.find(item=>item.id==='analysis').reason,'missing');
  assert.equal(result.find(item=>item.id==='procedure').reason,'explanation_required');
  assert.ok(!result.some(item=>item.id==='ethics'));
});
test('malformed entries remain open and follow-ups never imply validation', () => {
  const r = reproducibilityFollowUps({entries:{analysis:{status:'verified'}, ethics:{status:'not_applicable'}}});
  assert.equal(r.length,REPRODUCIBILITY_ITEMS.length);
  assert.equal(r.find(item=>item.id==='analysis').reason,'not_assessed');
  assert.equal(r.find(item=>item.id==='ethics').reason,'explanation_required');
});


test('live draft counts never credit documentation or applicability without valid evidence', () => {
  const draft = {entries:{
    research_question:{status:'documented',evidence:'Protocol p. 1'},
    study_design:{status:'documented',evidence:''},
    variables:{status:'documented',evidence:'x'.repeat(1201)},
    procedure:{status:'not_applicable',evidence:42},
    analysis:{status:'missing'},
    ethics:{status:'not_applicable',evidence:'Synthetic data'},
  }};
  const summary = reproducibilityDocumentationSummary(draft);
  assert.deepEqual(summary.counts,{not_assessed:5,documented:1,missing:1,not_applicable:1});
  const followUps = reproducibilityFollowUps(draft);
  assert.equal(followUps.length,summary.counts.not_assessed+summary.counts.missing);
  for(const id of ['study_design','variables','procedure']) assert.equal(followUps.find(item=>item.id===id).reason,'explanation_required');
});


test('live summary and follow-ups never credit inherited or array-shaped checklist entries', () => {
  const documented = { status: 'documented', evidence: 'Protocol p. 1' };
  const inherited = Object.create({ analysis: documented });
  inherited.ethics = { status: 'not_applicable', evidence: 'Synthetic data' };
  const review = { manuscript_reference: 'Study', entries: inherited };
  const validated = validateReproducibilityReview(review);
  assert.equal(validated.ok, true);
  assert.deepEqual(reproducibilityDocumentationSummary(review).counts, reproducibilityDocumentationSummary(validated.value).counts);
  assert.equal(reproducibilityDocumentationSummary(review).counts.documented, 0);
  assert.equal(reproducibilityFollowUps(review).find(item => item.id === 'analysis').reason, 'not_assessed');
  assert.ok(!reproducibilityFollowUps(review).some(item => item.id === 'ethics'));
  const malformed = { manuscript_reference: 'Study', entries: Object.assign([], { analysis: documented }) };
  assert.equal(validateReproducibilityReview(malformed).ok, false);
  assert.deepEqual(reproducibilityDocumentationSummary(malformed).counts, { not_assessed: 8, documented: 0, missing: 0, not_applicable: 0 });
  assert.equal(reproducibilityFollowUps(malformed).length, REPRODUCIBILITY_ITEMS.length);
});
