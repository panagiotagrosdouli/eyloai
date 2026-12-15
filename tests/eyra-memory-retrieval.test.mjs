import test from 'node:test';
import assert from 'node:assert/strict';
import { validateMemorySearchRows } from '../server/eyra-memory-retrieval.mjs';
const now = Date.parse('2026-12-15T12:00:00Z');
const row = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', category: 'project_context', content: 'Research in robotics', provenance: 'user_asserted', relevance: 0.8, expires_at: '2027-01-01T00:00:00Z' };
test('valid memory preserves explicit provenance and strips unrequested fields', () => {
  assert.deepEqual(validateMemorySearchRows([{ ...row, secret: 'private' }], now), [{ ...row, provenance: 'user_asserted_not_verified_scientific_evidence' }]);
  assert.deepEqual(validateMemorySearchRows([], now), []);
});
test('expired records never reach the model, including exact expiry boundary', () => {
  for (const expires_at of ['2026-12-15T12:00:00Z', '2026-12-15T11:59:59Z']) {
    assert.deepEqual(validateMemorySearchRows([{ ...row, expires_at }], now), []);
  }
});
test('malformed, duplicated or sparse rows fail closed', () => {
  for (const rows of [null, Array(1), [row, {...row, id: row.id.toUpperCase()}], Array(6).fill(row), [null], ...[{ id: [row.id] }, { content: ' ' }, { provenance: 'scientific' }, { relevance: -1 }, { relevance: NaN }, { expires_at: 0 }].map(patch => [{ ...row, ...patch }])]) {
    assert.throws(() => validateMemorySearchRows(rows, now), /invalid/);
  }
});
test('Unicode character limit agrees with the database character contract', () => {
  assert.equal(validateMemorySearchRows([{ ...row, content: '🧪'.repeat(2000) }], now).length, 1);
  assert.throws(() => validateMemorySearchRows([{ ...row, content: '🧪'.repeat(2001) }], now), /invalid/);
});
