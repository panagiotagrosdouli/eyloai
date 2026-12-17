import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateBackendContract } from '../scripts/check-backend-contract-readiness.mjs';

test('backend contract rejects absent and malformed evidence without authorizing production', () => {
  for (const report of [null, undefined, [], {}, { schema_version: '1' }, { schema_version: 1, rpcs: true, memory_tables: true, supervision_columns: true }]) {
    const result = evaluateBackendContract(report);
    assert.equal(result.metadata_passed, false);
    assert.equal(result.production_authorized, false);
    assert.ok(result.failures.length >= 14);
  }
});

test('backend contract rejects anonymous RPC access and non-boolean privilege evidence', () => {
  const name = 'public.accept_eylo_team_invite(uuid)';
  for (const item of [
    { present: true, authenticated_execute: true, anon_execute: true },
    { present: true, authenticated_execute: true, anon_execute: 'false' },
    { present: true, authenticated_execute: 'true', anon_execute: false },
  ]) {
    const result = evaluateBackendContract({ schema_version: 1, rpcs: { [name]: item } });
    assert.ok(result.failures.includes(name));
    assert.equal(result.production_authorized, false);
  }
});
