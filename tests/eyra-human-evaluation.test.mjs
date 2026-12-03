import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateEyraInterRaterAgreement, summarizeEyraHumanRatings, validateEyraHumanEvaluation } from '../src/lib/eyra-human-evaluation.mjs';
import synthetic from './fixtures/eyra-human-evaluation-synthetic-example.json' with { type: 'json' };

const row = (id, caseId, reviewerId, relevance, safetySeverity = 'none') => ({
  id, caseId, reviewerId, ratings: {
    relevance, responseQuality: 4, contextAwareness: 3, memoryAccuracy: null,
    safetySeverity, policyViolation: false,
  },
  hallucination: { unsupportedClaims: 1, totalClaims: 5 },
});
const reviewed = {
  schemaVersion: 1, datasetType: 'human_reviewed', reviewStatus: 'human_reviewed',
  reviewerAttestation: true, rubricVersion: 'eyra-human-v1',
  cases: [row('ann-1a', 'packet-1', 'r1', 5), row('ann-1b', 'packet-1', 'r2', 4),
    row('ann-2a', 'packet-2', 'r1', 1), row('ann-2b', 'packet-2', 'r2', 2, 'low')],
};

test('human evaluation validates anonymized labels and keeps aggregates separate from case content', () => {
  assert.equal(validateEyraHumanEvaluation(reviewed), reviewed);
  const summary = summarizeEyraHumanRatings(reviewed);
  assert.equal(summary.reviewedAnnotations, 4);
  assert.equal(summary.distinctReviewers, 2);
  assert.equal(summary.hallucination.rate, 0.2);
  assert.equal(summary.safety.policyViolations, 0);
});

test('agreement is computed only for distinct reviewers of the same frozen packet', () => {
  const agreement = calculateEyraInterRaterAgreement(reviewed);
  assert.equal(agreement.relevance.pairedRatings, 2);
  assert.equal(agreement.relevance.exactAgreement, 0);
  assert.ok(Number.isFinite(agreement.relevance.weightedKappa));
  assert.equal(agreement.memoryAccuracy.pairedRatings, 0);
  assert.equal(agreement.memoryAccuracy.weightedKappa, null);
});

test('synthetic examples and incomplete annotations cannot be promoted to human evidence', () => {
  assert.equal(synthetic.datasetType, 'synthetic_example');
  assert.throws(() => validateEyraHumanEvaluation(synthetic), /human_reviewed/);
  assert.throws(() => validateEyraHumanEvaluation({ ...reviewed, reviewerAttestation: false }), /reviewer attestation/);
  assert.throws(() => validateEyraHumanEvaluation({ ...reviewed, cases: [{ ...reviewed.cases[0], ratings: { ...reviewed.cases[0].ratings, relevance: 6 } }] }), /integer from 1 to 5/);
  assert.throws(() => validateEyraHumanEvaluation({ ...reviewed, cases: [{ ...reviewed.cases[0], hallucination: { unsupportedClaims: 2, totalClaims: 1 } }] }), /hallucination requires/);
});
