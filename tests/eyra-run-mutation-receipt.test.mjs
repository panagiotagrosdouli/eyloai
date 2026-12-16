import test from 'node:test';
import assert from 'node:assert/strict';
import { verifiedOwnedRunReceipt } from '../server/eyra-run-mutation-receipt.mjs';

const owner = '00000000-0000-4000-8000-000000000001';
const id = '20000000-0000-4000-8000-000000000001';
const receipt = { id, user_id: owner, status: 'cancelled' };

test('absence is different from a verified exact-owner mutation receipt', () => {
  assert.equal(verifiedOwnedRunReceipt([], owner, id, ['cancelled']), null);
  assert.equal(verifiedOwnedRunReceipt([receipt], owner, id, ['cancelled']), receipt);
});
test('malformed, duplicated, foreign or mismatched run evidence fails closed', () => {
  for (const rows of [null, {}, [null], [receipt, receipt], [{ ...receipt, id: owner }],
    [{ ...receipt, id: [id] }], [{ ...receipt, user_id: undefined }],
    [{ ...receipt, user_id: id }], [{ ...receipt, status: 'running' }],
    [{ ...receipt, status: ['cancelled'] }], [Object.create(receipt)]]) {
    assert.throws(() => verifiedOwnedRunReceipt(rows, owner, id, ['cancelled']), /Unverified/);
  }
});
test('stale reconciliation requires the exact manual-review error marker', () => {
  const stale = { ...receipt, status: 'needs_review', error_code: 'STALE_RUN_REQUIRES_MANUAL_REVIEW' };
  assert.equal(verifiedOwnedRunReceipt([stale], owner, id, ['needs_review'], stale.error_code), stale);
  for (const code of [undefined, 'OTHER_FAILURE', [stale.error_code]]) {
    assert.throws(() => verifiedOwnedRunReceipt([{ ...stale, error_code: code }], owner, id,
      ['needs_review'], stale.error_code), /Unverified/);
  }
});
test('deletion receipt must describe a recognized terminal run', () => {
  const terminal = ['completed', 'failed', 'partial', 'cancelled', 'needs_review'];
  for (const status of terminal) {
    const row = { ...receipt, status };
    assert.equal(verifiedOwnedRunReceipt([row], owner, id, terminal), row);
  }
  for (const status of ['running', 'unknown', null]) {
    assert.throws(() => verifiedOwnedRunReceipt([{ ...receipt, status }], owner, id, terminal), /Unverified/);
  }
});
