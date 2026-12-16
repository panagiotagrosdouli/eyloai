import test from 'node:test';
import assert from 'node:assert/strict';
import { collectScientificReviewItems, SCIENTIFIC_ARTIFACTS, updateScientificReview, verifyScientificReviewReceipt } from '../src/lib/scientific-quality-review.mjs';

test('review discovery connects all five saved research artifact types without manufacturing assessments', () => {
  const project = {
    evidence_matrix: { ai_draft: { rows: [{ study_design: 'Not reported in the available record.', dataset: 'Not reported in the available record.', findings: 'Claim from matrix', limitations: 'Not reported in the available record.', paper_id: 'paper-1', evidence_scope: 'abstract_only' }] } },
    literature_review: { ai_draft: { sections: [{ claims: [{ text: 'Review claim', source_ids: ['paper-1'] }] }] } },
    research_proposal: { draft: { sections: [{ claims: [{ text: 'Proposal claim', source_ids: ['paper-2'] }] }] } },
    research_methodology: { edited_topics: { methods: { claims: [{ text: 'Method claim', source_ids: ['paper-3'] }] } } },
    grant_proposal: { edited_sections: [{ content: 'Grant claim', source_ids: ['paper-4'] }] },
  };
  const rows = collectScientificReviewItems(project);
  assert.deepEqual(rows.map(row => row.artifact_label), SCIENTIFIC_ARTIFACTS.map(item => item.label));
  assert.ok(rows.every(row => row.assessment === 'not_yet_reviewed'));
  assert.equal(rows[0].recorded_evidence_scope, 'abstract_only');
  assert.equal(rows[0].evidence_scope, 'none');
  assert.ok(rows[1].automated_findings.some(item => item.includes('metadata')));
});

test('review annotations remain project-scoped data and require a valid semantic assessment label', () => {
  const project = { id: 'project-owner-a', scientific_quality_review: {}, research_proposal: { sections: [{ claims: [{ text: 'A saved claim', source_ids: ['paper-a'] }] }] } };
  const [claim] = collectScientificReviewItems(project);
  const updated = updateScientificReview(project, claim.id, { assessment: 'partially_supported', evidence_scope: 'abstract_only', annotation: 'Inspected the abstract only.', limitation: 'Full text unavailable.' }, { now: '2026-01-01T00:00:00.000Z' });
  assert.equal(updated[claim.id].assessment, 'partially_supported');
  assert.deepEqual(updated[claim.id].source_ids, ['paper-a']);
  assert.equal(updated[claim.id].reviewed_at, '2026-01-01T00:00:00.000Z');
  assert.throws(() => updateScientificReview(project, claim.id, { assessment: 'supported_by_inspected_evidence' }), /requires recorded inspection/);
  const inspected = updateScientificReview(project, claim.id, { assessment: 'supported_by_inspected_evidence', evidence_scope: 'abstract_only' });
  assert.equal(inspected[claim.id].evidence_scope, 'abstract_only');
  assert.throws(() => updateScientificReview(project, claim.id, { assessment: 'peer_review_passed' }), /supported scientific review state/);
  assert.throws(() => updateScientificReview(project, 'another-project-claim', { assessment: 'unsupported' }), /no longer present/);
});

test('saving one claim review preserves existing review records for other artifacts', () => {
  const previous = { assessment: 'not_yet_reviewed', annotation: 'Keep this separate project note.' };
  const project = { scientific_quality_review: { 'other-artifact:record': previous }, literature_review: { ai_draft: { sections: [{ claims: [{ text: 'A second claim', source_ids: ['paper-b'] }] }] } } };
  const [claim] = collectScientificReviewItems(project);
  assert.throws(() => updateScientificReview(project, claim.id, { assessment: 'unsupported' }), /requires recorded inspection/);
  const result = updateScientificReview(project, claim.id, { assessment: 'unsupported', evidence_scope: 'abstract_only', annotation: 'Inspected the available abstract; it does not support this claim.' });
  assert.deepEqual(result['other-artifact:record'], previous);
  assert.equal(result[claim.id].assessment, 'unsupported');
});

test('saving a structural citation link never creates an automated support verdict', () => {
  const project = { grant_proposal: { sections: [{ content: 'Claim text', source_ids: ['valid-id'] }] } };
  const [item] = collectScientificReviewItems(project);
  assert.deepEqual(item.source_ids, ['valid-id']);
  assert.equal(item.assessment, 'not_yet_reviewed');
  assert.ok(item.automated_findings.length);
});

test('review binding includes exact claim, sources and recorded evidence scope; legacy assessments never transfer', () => {
  const project={literature_review:{sections:[{claims:[{text:'Claim',source_ids:['a'],evidence_scope:'abstract_only'}]}]}};
  const [item]=collectScientificReviewItems(project);
  const review=updateScientificReview(project,item.id,{assessment:'partially_supported',evidence_scope:'full_text',annotation:'Inspected text',claim_binding:item.claim_binding});
  const saved={...project,scientific_quality_review:review};
  const [loaded]=collectScientificReviewItems(saved);
  assert.equal(loaded.assessment,'partially_supported');
  assert.equal(loaded.evidence_scope,'full_text');
  assert.equal(loaded.recorded_evidence_scope,'abstract_only');
  const changed={...saved,literature_review:{sections:[{claims:[{text:'Claim',source_ids:['b'],evidence_scope:'abstract_only'}]}]}};
  assert.equal(collectScientificReviewItems(changed)[0].assessment,'not_yet_reviewed');
  const legacy={...saved,scientific_quality_review:{[item.id]:{assessment:'partially_supported'}}};
  assert.equal(collectScientificReviewItems(legacy)[0].assessment,'not_yet_reviewed');
  assert.throws(()=>updateScientificReview(legacy,item.id,{assessment:'not_yet_reviewed'}),/conflicting review identity/);
  assert.throws(()=>updateScientificReview(project,item.id,{claim_binding:'other'}),/claim changed/);
  assert.throws(()=>updateScientificReview(project,item.id,{annotation:'x'.repeat(2001)}),/oversized/);
});
test('scientific review receipt matches content regardless of JSONB object-key order',()=>{
  const intended={a:{assessment:'not_yet_reviewed',annotation:'Note'}};
  const saved={id:'p',updated_date:'2026-12-13T10:00:00Z',scientific_quality_review:{a:{annotation:'Note',assessment:'not_yet_reviewed'}}};
  assert.doesNotThrow(()=>verifyScientificReviewReceipt(saved,'p',intended));
  assert.throws(()=>verifyScientificReviewReceipt({...saved,id:'other'},'p',intended),/could not be verified/);
  assert.throws(()=>verifyScientificReviewReceipt({...saved,scientific_quality_review:{}},'p',intended),/could not be verified/);
});


test('scientific review source identities and assessment states are not coerced', () => {
  const project = { literature_review: { sections: [{ claims: [{
    text: 'Candidate claim',
    source_ids: ['paper-a', { id: 'paper-b' }, 12, '12', null, false, {}, ['paper-c'],
      { id: ['paper-d'] }, Object.create({ id: 'paper-e' }), ' paper-f ', NaN],
  }] }] } };
  const [item] = collectScientificReviewItems(project);
  assert.deepEqual(item.source_ids, ['paper-a', 'paper-b', '12']);
  for (const assessment of [['partially_supported'], { toString: () => 'partially_supported' }, null, '']) {
    assert.throws(() => updateScientificReview(project, item.id, { assessment, evidence_scope: 'abstract_only' }), /supported scientific review state/);
  }
  for (const evidence_scope of [['abstract_only'], { toString: () => 'abstract_only' }, null, '']) {
    assert.throws(() => updateScientificReview(project, item.id, { assessment: 'partially_supported', evidence_scope }), /valid evidence access state/);
  }
  const saved = updateScientificReview(project, item.id, { assessment: 'partially_supported', evidence_scope: 'abstract_only' });
  assert.equal(saved[item.id].assessment, 'partially_supported');
  assert.deepEqual(saved[item.id].source_ids, item.source_ids);
  const missing = { literature_review: { sections: [{ claims: [{ text: 'Unlinked claim', source_ids: [{}, ['paper-a']] }] }] } };
  const [unlinked] = collectScientificReviewItems(missing);
  assert.deepEqual(unlinked.source_ids, []);
  assert.ok(unlinked.automated_findings.some(finding => finding.includes('No linked source identifiers')));
});
