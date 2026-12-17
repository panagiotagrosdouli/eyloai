import test from 'node:test';
import assert from 'node:assert/strict';
import { assessMergeEligibility } from '../scripts/check-merge-eligibility.mjs';

const event = (overrides = {}) => ({ pull_request: {
  state: 'open', base: { ref: 'main' }, head: { ref: 'fix/real-implementation' },
  draft: false, title: 'Fix workspace behavior', ...overrides,
} });

test('ordinary ready implementation is eligible for further review, not approved for release', () => {
  assert.deepEqual(assessMergeEligibility(event()), { eligible: true, reason: 'not_marked_test_only_or_draft' });
});
test('test-only title remains ineligible after marking ready', () => {
  for (const title of ['TEST ONLY — DO NOT MERGE: integration', 'test-only: fixture', 'Do not merge', "Don't merge", 'ＴＥＳＴ ＯＮＬＹ']) {
    assert.deepEqual(assessMergeEligibility(event({ title })), { eligible: false, reason: 'test_only_pull_request' });
  }
});
test('reserved QA branch remains ineligible after title edit', () => {
  for (const ref of ['qa/eylo-integrated-1331-1335-20261217', 'qa/argus-integrated-eyra-queue-20261217', 'test-only/evidence']) {
    assert.equal(assessMergeEligibility(event({ head: { ref } })).eligible, false);
  }
});
test('draft and missing or malformed event metadata fail closed', () => {
  assert.equal(assessMergeEligibility(event({ draft: true })).reason, 'draft_pull_request');
  for (const input of [null, {}, event({ draft: 'false' }), event({ head: {} }), event({ title: '' }), event({ base: { ref: 'other' } }), event({ state: 'closed' })]) {
    assert.equal(assessMergeEligibility(input).eligible, false);
  }
});
