import test from 'node:test';
import assert from 'node:assert/strict';
import { staleReviewMode, STALE_REVIEW_CODE } from '../server/eyra-stale-review-policy.mjs';
const now = Date.parse('2026-12-15T12:00:00Z');
const running = minutes => ({ status: 'running', updated_at: new Date(now - minutes * 60000).toISOString() });
test('only sufficiently old running records can transition', () => {
  assert.equal(staleReviewMode(running(30), now), 'transition');
  assert.equal(staleReviewMode(running(29), now), 'reject');
  assert.equal(staleReviewMode(running(-1), now), 'reject');
  assert.equal(staleReviewMode({status:'running',updated_at:'invalid'}, now), 'reject');
});
test('only the exact stale review marker permits reconciliation', () => {
  assert.equal(staleReviewMode({status:'needs_review',error_code:STALE_REVIEW_CODE}, now), 'reconcile');
  for (const error_code of [null, 'OTHER_FAILURE', [STALE_REVIEW_CODE]]) {
    assert.equal(staleReviewMode({status:'needs_review',error_code}, now), 'reject');
  }
});
test('no other terminal or unknown state grants a recovery transition', () => {
  for (const status of ['completed','cancelled','partial','failed','unknown',null]) {
    assert.equal(staleReviewMode({...running(60),status,error_code:STALE_REVIEW_CODE}, now), 'reject');
  }
  assert.equal(staleReviewMode(null, now), 'reject');
});
