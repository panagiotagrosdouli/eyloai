import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { verifySupabaseReconciliationManifest, validateHistoricalReconciliationEvidence } from '../scripts/verify-supabase-reconciliation-manifest.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const path = new URL('../docs/release/supabase-reconciliation-2026-11-28.json', import.meta.url);
const manifest = JSON.parse(readFileSync(path, 'utf8'));

test('read-only Supabase reconciliation snapshot matches local migration count and historical SQL fingerprints', () => {
  const result = verifySupabaseReconciliationManifest(manifest, root);
  assert.equal(result.valid, true, result.errors.join(', '));
  assert.equal(manifest.local_migration_files, 33);
  assert.equal(result.local_migration_files, 54);
  assert.equal(result.later_local_migrations, 13);
  assert.equal(result.pending_local_migrations, 8);
  assert.equal(result.prior_fingerprints_checked, 19);
  assert.equal(result.exact_sql_matches, 18);
  assert.equal(result.known_divergences, 1);
});

test('reconciliation refuses to imply staging or production release approval', () => {
  const altered = structuredClone(manifest);
  altered.staging.branch_status = 'READY';
  altered.release_decision = 'GO';
  assert.equal(verifySupabaseReconciliationManifest(altered, root).valid, false);
});

test('reconciliation rejects changed or applied pending migrations', () => {
  const changedHash = structuredClone(manifest);
  changedHash.pending_local_migrations[0].sha256 = '0'.repeat(64);
  assert.equal(verifySupabaseReconciliationManifest(changedHash, root).valid, false);

  const markedApplied = structuredClone(manifest);
  markedApplied.pending_local_migrations[0].applied_to_observed_project = true;
  assert.equal(verifySupabaseReconciliationManifest(markedApplied, root).valid, false);
});

const fingerprints = JSON.parse(readFileSync(new URL('../docs/release/supabase-applied-sql-fingerprints-2026-11-20.json', import.meta.url), 'utf8'));
test('historical fingerprint evidence rejects unsafe scope and paths before reading SQL', () => {
  assert.deepEqual(validateHistoricalReconciliationEvidence(manifest, fingerprints), []);
  for (const patch of [
    { prior_sql_fingerprint_manifest: '../../outside.json' },
    { project_ref: 'abcdefghijklmnopqrst' },
    { observation_mode: 'write' },
    { production_changes_made: true },
  ]) assert.equal(verifySupabaseReconciliationManifest({ ...manifest, ...patch }, root).valid, false);
  for (const patch of [
    { remote_application_authorized: true }, { sql_text_comparison_only: false }, { project_ref: 'abcdefghijklmnopqrst' },
  ]) assert.ok(validateHistoricalReconciliationEvidence(manifest, { ...fingerprints, ...patch }).length);
});
test('historical fingerprint ledger requires exact unique version/file mappings and the recorded divergence', () => {
  for (const modify of [
    value => { value.items[0].local_file = '../../outside.sql'; },
    value => { value.items[0].remote_version = value.items[1].remote_version; },
    value => { value.items[0].local_file = value.items[1].local_file; },
    value => { value.items[0].remote_version = '20260101000000'; },
    value => { value.items[0].remote_md5 = 'invalid'; },
    value => { value.items[0].classification = 'divergent_sql_requires_review'; },
    value => { value.items[2].classification = 'exact_sql_match'; },
    value => { value.items.pop(); },
  ]) {
    const changed = structuredClone(fingerprints);
    modify(changed);
    assert.ok(validateHistoricalReconciliationEvidence(manifest, changed).length);
  }
});

const plan = JSON.parse(readFileSync(new URL('../supabase/migration-review-plan.json', import.meta.url), 'utf8'));
const laterMigration = plan.files.find(item => item.name === '20261214212000_auth_membership_peer_cascade.sql');
assert.ok(laterMigration);
for (const [label, mutate] of [
  ['missing historical count', value => { delete value.local_migration_files; }],
  ['non-numeric historical count', value => { value.local_migration_files = '33'; }],
  ['rewritten historical count', value => { value.local_migration_files = 32; }],
  ['missing pending inventory', value => { delete value.pending_local_migrations; }],
  ['empty pending inventory', value => { value.pending_local_migrations = []; }],
  ['truncated pending inventory', value => { value.pending_local_migrations.pop(); }],
  ['duplicate pending migration', value => { value.pending_local_migrations[0] = { ...value.pending_local_migrations[1] }; }],
  ['later migration substituted for historical pending migration', value => { value.pending_local_migrations[0] = { name: laterMigration.name, sha256: laterMigration.sha256, applied_to_observed_project: false }; }],
]) {
  test('dated reconciliation rejects ' + label, () => {
    const changed = structuredClone(manifest);
    mutate(changed);
    assert.equal(verifySupabaseReconciliationManifest(changed, root).valid, false);
  });
}

test('historical pending inventory is order-independent without rewriting counts', () => {
  const shuffled = structuredClone(manifest);
  shuffled.pending_local_migrations.reverse();
  const result = verifySupabaseReconciliationManifest(shuffled, root);
  assert.equal(result.valid, true);
  assert.equal(result.pending_local_migrations, 8);
  assert.equal(result.later_local_migrations, 13);
});
