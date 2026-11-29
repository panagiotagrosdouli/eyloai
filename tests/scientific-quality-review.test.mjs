import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { collectScientificReviewItems, SCIENTIFIC_ARTIFACTS, updateScientificReview } from '../src/lib/scientific-quality-review.mjs';

const reviewPage = readFileSync(new URL('../src/components/projects/ScientificQualityReview.jsx', import.meta.url), 'utf8');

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
  assert.equal(rows[0].evidence_scope, 'abstract_only');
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

test('review UI compares the exact claim with owner-linked saved abstract and requires human assessment', () => {
  assert.match(reviewPage, /paper\.project_id === project\.id/);
  assert.match(reviewPage, /Compare this claim with the saved source/);
  assert.match(reviewPage, /Saved abstract/);
  assert.match(reviewPage, /slice\(0, 8000\)/);
  assert.match(reviewPage, /side-by-side source aid, not an automated support judgment/);
  assert.match(reviewPage, /Reviewer assessment/);
  assert.match(reviewPage, /Evidence inspected by reviewer/);
});
