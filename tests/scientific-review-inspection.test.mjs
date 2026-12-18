import test from 'node:test';
import assert from 'node:assert/strict';
import { collectScientificReviewItems, updateScientificReview } from '../src/lib/scientific-quality-review.mjs';

function fixture(scope) {
  return { literature_review: { sections: [{ claims: [{ text: 'Claim', source_ids: ['paper-a'], evidence_scope: scope }] }] } };
}

test('recorded source access never implies human inspection', () => {
  for (const scope of ['abstract_only', 'full_text', 'official_call', 'metadata_only', 'none']) {
    const project = fixture(scope);
    const [item] = collectScientificReviewItems(project);
    assert.equal(item.recorded_evidence_scope, scope);
    assert.equal(item.evidence_scope, 'none');
    assert.equal(item.assessment, 'not_yet_reviewed');
    for (const assessment of ['supported_by_inspected_evidence', 'partially_supported', 'unsupported', 'contradicted']) {
      assert.throws(() => updateScientificReview(project, item.id, { assessment }), /requires recorded inspection/);
    }
  }
});

test('explicit reviewer inspection is preserved only on the exact claim binding', () => {
  const project = fixture('full_text');
  const [item] = collectScientificReviewItems(project);
  const saved = updateScientificReview(project, item.id, { assessment: 'partially_supported', evidence_scope: 'abstract_only', annotation: 'Abstract inspected.' });
  const [loaded] = collectScientificReviewItems({ ...project, scientific_quality_review: saved });
  assert.equal(loaded.recorded_evidence_scope, 'full_text');
  assert.equal(loaded.evidence_scope, 'abstract_only');
  assert.equal(loaded.assessment, 'partially_supported');
  const [changed] = collectScientificReviewItems({ ...fixture('abstract_only'), scientific_quality_review: saved });
  assert.equal(changed.evidence_scope, 'none');
  assert.equal(changed.assessment, 'not_yet_reviewed');
});
