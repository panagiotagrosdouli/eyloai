import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { requireEntityVersion, requireVersionedWriteResult, assertVersionedWriteBase } from '../src/lib/entity-optimistic-version.mjs';
import { reviewSavedGapCandidate } from '../src/lib/gap-candidate-review.mjs';

test('version-aware update requires a previously loaded database timestamp', () => {
  assert.equal(requireEntityVersion('2026-11-12T06:00:00Z'), '2026-11-12T06:00:00Z');
  for (const invalid of ['', null, 'unknown']) {
    assert.throws(() => requireEntityVersion(invalid), error => error.code === 'ENTITY_VERSION_REQUIRED');
  }
});

test('zero-row update is a conflict rather than a successful data save', () => {
  assert.throws(() => requireVersionedWriteResult({ data: null, error: null }),
    error => error.code === 'ENTITY_CONFLICT');
  assert.throws(() => requireVersionedWriteResult({ data: {}, error: null }),
    error => error.code === 'ENTITY_CONFLICT');
  const err = new Error('Network failure');
  assert.throws(() => requireVersionedWriteResult({ error: err }), error => error === err);
  assert.equal(requireVersionedWriteResult({ data: { id: 'owned-record' }, error: null }).id, 'owned-record');
});

test('the repository implements a conditional update under owner and updated_date predicates', () => {
  const source = readFileSync(new URL('../src/services/supabase-entities.js', import.meta.url), 'utf8');
  const start = source.indexOf('async updateIfUnchanged(entityId, patch, expectedUpdatedDate, expectedOwnerId = null)');
  const end = source.indexOf('async delete(entityId', start);
  assert.ok(start >= 0 && end > start);
  const guarded = source.slice(start, end);
  assert.match(guarded, /expectedOwnerId && user\.id !== expectedOwnerId/);
  assert.match(guarded, /this\.get\(entityId, user\.id\)/);
  assert.match(guarded, /requireEntityVersion\(expectedUpdatedDate\)/);
  assert.match(guarded, /\.eq\('user_id', user\.id\)/);
  assert.match(guarded, /\.eq\('updated_date', version\)/);
  assert.match(guarded, /requireVersionedWriteResult\(result, \{ entityId, ownerId: user.id \}\)/);
  assert.match(guarded, /requireVersionedWriteResult\(result, \{ entityId, ownerId: user.id \}\);\s*await getUsableSession\(\{ required: true, validate: true, expectedUserId: user.id \}\)/);
});

test('stale human reviews surface conflicts rather than overwriting another tab', async () => {
  const original = { question: 'Important question', recorded_at: '2026-11-12T06:00:00Z' };
  const project = { id: 'owned-project', user_id: 'owner-a', updated_date: '2026-11-12T06:15:00Z', gap_candidates: [original] };
  let versionChecked = null;
  const entities = { Project: {
    async get(id, ownerId) { assert.equal(id, project.id); assert.equal(ownerId, project.user_id); return project; },
    async updateIfUnchanged(id, patch, version, ownerId) {
      assert.equal(ownerId, project.user_id);
      versionChecked = version;
      assert.equal(id, project.id);
      assert.equal(patch.gap_candidates[0].review_status, 'needs_more_evidence');
      throw Object.assign(new Error('This project changed in another tab.'), { code: 'ENTITY_CONFLICT' });
    },
  } };
  await assert.rejects(() => reviewSavedGapCandidate({
    entities, projectId: project.id, ownerId: project.user_id, index: 0,
    expected: original, status: 'needs_more_evidence', note: 'Further evidence needed',
    reviewedAt: '2026-11-12T06:20:00Z',
  }), error => error.code === 'ENTITY_CONFLICT');
  assert.equal(versionChecked, project.updated_date);
});

test('conditional project writes require a matching record, owner and version in the receipt', () => {
  const expected = { entityId: 'project-a', ownerId: 'owner-a' };
  const row = { id: expected.entityId, user_id: expected.ownerId, updated_date: '2026-12-13T08:00:00Z' };
  assert.equal(requireVersionedWriteResult({ data: row }, expected), row);
  for (const data of [{ ...row, user_id: 'owner-b' }, { ...row, user_id: undefined }]) {
    assert.throws(() => requireVersionedWriteResult({ data }, expected), error => error.code === 'ENTITY_OWNER_MISMATCH');
  }
  for (const data of [{ ...row, id: 'project-b' }, { ...row, updated_date: null }, { ...row, updated_date: 'invalid' }, [row], null]) {
    assert.throws(() => requireVersionedWriteResult({ data }, expected), error => error.code === 'ENTITY_CONFLICT');
  }
});

test('conditional update rejects stale reads without truncating database timestamp precision', () => {
  const version = '2026-12-13T08:00:00.123456+00:00';
  const existing = { id: 'project-a', updated_date: version };
  assert.doesNotThrow(() => assertVersionedWriteBase(existing, 'project-a', version));
  for (const bad of [null, { ...existing, id: 'project-b' },
    { ...existing, updated_date: '2026-12-13T08:00:00.123457+00:00' },
    { ...existing, updated_date: null }]) {
    assert.throws(() => assertVersionedWriteBase(bad, 'project-a', version), error => error.code === 'ENTITY_CONFLICT');
  }
  assert.throws(() => assertVersionedWriteBase(existing, 'project-a', 'invalid'), error => error.code === 'ENTITY_VERSION_REQUIRED');
  const source = readFileSync(new URL('../src/services/supabase-entities.js', import.meta.url), 'utf8');
  const guarded = source.slice(source.indexOf('async updateIfUnchanged('), source.indexOf('async completeRecurrence('));
  assert.match(guarded, /assertVersionedWriteBase\(existing, entityId, version\)/);
  assert.match(guarded, /await getUsableSession\(\{ required: true, validate: true, expectedUserId: user.id \}\);\s*const result = await requireSupabase\(\).from\(table\).update\(write\)/);
});
