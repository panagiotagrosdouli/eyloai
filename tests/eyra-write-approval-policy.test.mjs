import test from 'node:test';
import assert from 'node:assert/strict';
import { eyraWriteApprovalMode } from '../server/eyra-write-approval-policy.mjs';

const ready = {
  EYRA_FIELD_APPROVAL_ENABLED: 'true',
  EYRA_DURABLE_RUNS_ENABLED: 'true',
  EYRA_WRITE_APPROVAL_SECRET: 's'.repeat(32),
};
test('exact approval intent does not become legacy when readiness fails', () => {
  for (const patch of [
    { EYRA_DURABLE_RUNS_ENABLED: undefined },
    { EYRA_DURABLE_RUNS_ENABLED: 'false' },
    { EYRA_WRITE_APPROVAL_SECRET: undefined },
    { EYRA_WRITE_APPROVAL_SECRET: 'short' },
    { EYRA_WRITE_APPROVAL_SECRET: 'x'.repeat(31) },
    { EYRA_WRITE_APPROVAL_SECRET: 123 },
  ]) assert.equal(eyraWriteApprovalMode({ ...ready, ...patch }), 'unavailable');
});
test('fully configured exact approval is ready', () => {
  assert.equal(eyraWriteApprovalMode(ready), 'exact');
  assert.equal(eyraWriteApprovalMode({ ...ready, EYRA_WRITE_APPROVAL_SECRET: 'α'.repeat(16) }), 'exact');
});
test('unset or explicitly disabled flag preserves the existing legacy mode', () => {
  assert.equal(eyraWriteApprovalMode({}), 'legacy');
  assert.equal(eyraWriteApprovalMode({ ...ready, EYRA_FIELD_APPROVAL_ENABLED: 'false' }), 'legacy');
});

test('malformed explicit approval configuration never selects legacy writes', () => {
  for (const value of ['', 'TRUE', 'False', ' true ', '1', '0', 'yes', 'off', true, null]) {
    assert.equal(eyraWriteApprovalMode({ ...ready, EYRA_FIELD_APPROVAL_ENABLED: value }), 'unavailable');
  }
});
