import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { compareMigrationHistory, compareSchemaEvidence, reconcileMigrationFingerprints } from '../scripts/integration/migration-history-diff.mjs';

test('remote-only and local-only migration versions are reported without SQL', () => {
  const result = compareMigrationHistory(
    [{ version: '20261115185428' }, { version: '20261115191303' }],
    ['20261113113010_shared_discovery_quota.sql', '20261115190203_bridge_legacy_workspace_schema.sql'],
  );
  assert.equal(result.remote_count, 2);
  assert.equal(result.local_count, 2);
  assert.deepEqual(result.remote_only_versions, ['20261115185428', '20261115191303']);
  assert.equal(result.remote_history_verified, false);
  assert.equal(result.remote_application_authorized, false);
  assert.equal('sql' in result, false);
});

test('only exact version matches pass the preflight', () => {
  const result = compareMigrationHistory(
    [{ version: '20261115185428' }],
    ['20261115185428_shared_discovery_quota.sql'],
  );
  assert.equal(result.remote_history_verified, true);
  assert.deepEqual(result.remote_only_versions, []);
  assert.equal(result.remote_application_authorized, false);
});

test('invalid or ambiguous inventories fail closed', () => {
  assert.throws(() => compareMigrationHistory(['20261115185428', '20261115185428'], []), /duplicate/);
  assert.throws(() => compareMigrationHistory(['20261115185428'], ['../bad.sql']), /Invalid/);
  const ambiguous = compareMigrationHistory([], ['20261115185428_a.sql', '20261115185428_b.sql']);
  assert.equal(ambiguous.remote_history_verified, false);
  assert.deepEqual(ambiguous.ambiguous_local_versions, [{
    version: '20261115185428',
    files: ['20261115185428_a.sql', '20261115185428_b.sql'],
  }]);
  assert.throws(() => compareMigrationHistory([{ version: 'abc' }], []), /Invalid/);
});

test('real migration directory yields a useful fail-closed report for legacy 20260803 prefixes', () => {
  const local = readdirSync(new URL('../supabase/migrations/', import.meta.url))
    .filter(name => name.endsWith('.sql'));
  const result = compareMigrationHistory([{ version: '20261115185428' }], local);
  assert.ok(result.local_count >= 33);
  assert.equal(result.remote_history_verified, false);
  assert.ok(result.remote_only_versions.includes('20261115185428'));
  assert.deepEqual(result.ambiguous_local_versions.find(item => item.version === '20260803')?.files, [
    '20260803_eylo_core_entities.sql',
    '20260803_eylo_monitoring_entities.sql',
  ]);
  assert.equal(result.remote_application_authorized, false);
});

test('a duplicate exact match is never reported as verified', () => {
  const result = compareMigrationHistory(
    [{ version: '20261115185428' }],
    ['20261115185428_a.sql', '20261115185428_b.sql'],
  );
  assert.deepEqual(result.matching_versions, []);
  assert.deepEqual(result.remote_only_versions, []);
  assert.equal(result.remote_history_verified, false);
});

test('empty remote inventory cannot be treated as a verified hosted migration history', () => {
  const result = compareMigrationHistory([], []);
  assert.equal(result.remote_history_verified, false);
  assert.equal(result.remote_application_authorized, false);
});

test('fingerprint reconciliation distinguishes exact version, content-only matches, divergence and missing content', () => {
  const result = reconcileMigrationFingerprints([
    { version: '20261129163111', name: 'indexed', sql_md5: 'a'.repeat(32) },
    { version: '20261129163112', name: 'renamed', sql_md5: 'b'.repeat(32) },
    { version: '20261129163113', name: 'security_hardening', sql_md5: 'c'.repeat(32) },
    { version: '20261129163114', name: 'remote_restore', sql_md5: 'd'.repeat(32) },
  ], [
    { filename: '20261129163111_indexed.sql', sql_md5: 'a'.repeat(32) },
    { filename: '20261129170000_renamed.sql', sql_md5: 'b'.repeat(32) },
    { filename: '20261129180000_security_hardening.sql', sql_md5: 'e'.repeat(32) },
    { filename: '20261129190000_local_only.sql', sql_md5: 'f'.repeat(32) },
  ]);
  assert.deepEqual(result.remote_inventory.map((item) => item.status), [
    'EXACT_VERSION_AND_CONTENT_MATCH', 'CONTENT_MATCH_VERSION_MISMATCH', 'CONTENT_DIVERGENCE', 'REMOTE_ONLY',
  ]);
  assert.deepEqual(result.local_inventory.map((item) => item.status), ['LOCAL_ONLY']);
  assert.equal(result.remote_history_verified, false);
  assert.equal(result.schema_equivalence_verified, false);
  assert.equal(result.remote_application_authorized, false);
});

test('matching version wins over a repeated content fingerprint, while ambiguity is reported', () => {
  const digest = 'a'.repeat(32);
  const result = reconcileMigrationFingerprints([
    { version: '20261129163111', name: 'one', sql_md5: digest },
    { version: '20261129163112', name: 'absent', sql_md5: digest },
  ], [
    { filename: '20261129163111_one.sql', sql_md5: digest },
    { filename: '20261129163113_duplicate.sql', sql_md5: digest },
  ]);
  assert.equal(result.remote_inventory[0].status, 'EXACT_VERSION_AND_CONTENT_MATCH');
  assert.equal(result.remote_inventory[0].fingerprint_ambiguous, true);
  assert.equal(result.remote_inventory[1].status, 'UNKNOWN');
  assert.equal(result.remote_history_verified, false);
});

test('one local migration is never matched to multiple remote versions', () => {
  const digest = 'a'.repeat(32);
  const result = reconcileMigrationFingerprints([
    { version: '20261129163111', name: 'first', sql_md5: digest },
    { version: '20261129163112', name: 'second', sql_md5: digest },
  ], [
    { filename: '20261129163113_shared.sql', sql_md5: digest },
  ]);
  assert.deepEqual(result.remote_inventory.map((item) => item.status), ['UNKNOWN', 'UNKNOWN']);
  assert.deepEqual(result.remote_inventory.map((item) => item.reason), [
    'ambiguous_remote_fingerprint', 'ambiguous_remote_fingerprint',
  ]);
  assert.ok(result.remote_inventory.every((item) => item.local_matches.length === 1));
  assert.equal(result.remote_history_verified, false);
});

test('a fingerprint alias cannot take a local file already claimed by an exact version', () => {
  const digest = 'b'.repeat(32);
  const result = reconcileMigrationFingerprints([
    { version: '20261129163111', name: 'exact', sql_md5: digest },
    { version: '20261129163112', name: 'alias', sql_md5: digest },
  ], [
    { filename: '20261129163111_exact.sql', sql_md5: digest },
  ]);
  assert.deepEqual(result.remote_inventory.map((item) => item.status), [
    'EXACT_VERSION_AND_CONTENT_MATCH', 'UNKNOWN',
  ]);
  assert.equal(result.remote_inventory[1].reason, 'fingerprint_claims_exact_version_mapping');
  assert.equal(result.remote_history_verified, false);
});

test('explicit version aliases require matching remote/local fingerprints and never verify synchronized history', () => {
  const digest = 'a'.repeat(32);
  const remote = [{ version: '20261129163112', name: 'renamed', sql_md5: digest }];
  const local = [{ filename: '20261129163111_original.sql', sql_md5: digest }];
  const alias = {
    remote_version: '20261129163112',
    remote_name: 'renamed',
    local_version: '20261129163111',
    local_filename: '20261129163111_original.sql',
    sql_md5: digest,
  };
  const result = reconcileMigrationFingerprints(remote, local, undefined, [alias]);
  assert.equal(result.remote_inventory[0].status, 'VERIFIED_SEMANTIC_EQUIVALENCE');
  assert.equal(result.remote_inventory[0].reason, 'explicit_version_alias_with_matching_fingerprint');
  assert.equal(result.version_aliases_verified, 1);
  assert.equal(result.remote_history_verified, false);
  assert.equal(result.remote_application_authorized, false);

  assert.throws(() => reconcileMigrationFingerprints(remote, local, undefined, [{ ...alias, sql_md5: 'b'.repeat(32) }]), /does not match/);
  assert.throws(() => reconcileMigrationFingerprints(remote, local, undefined, [alias, alias]), /duplicate|ambiguous/);
});

test('malformed, incomplete and duplicate fingerprint inventories fail closed', () => {
  assert.throws(() => reconcileMigrationFingerprints([], [{ filename: '20261129163111_one.sql' }]), /Invalid/);
  assert.throws(() => reconcileMigrationFingerprints([
    { version: '20261129163111', name: 'one', sql_md5: 'bad' },
  ], []), /Invalid/);
  assert.throws(() => reconcileMigrationFingerprints([
    { version: '20261129163111', name: 'one', sql_md5: 'a'.repeat(32) },
    { version: '20261129163111', name: 'duplicate', sql_md5: 'b'.repeat(32) },
  ], []), /duplicate/);
  assert.throws(() => reconcileMigrationFingerprints([], [
    { filename: '20261129163111_one.sql', sql_md5: 'a'.repeat(32) },
    { filename: '20261129163111_one.sql', sql_md5: 'b'.repeat(32) },
  ]), /duplicate/);
});

test('captured Supabase inventory reconciles every remote version without claiming schema equivalence', () => {
  const snapshot = JSON.parse(readFileSync(new URL('../docs/release/supabase-migration-history-2026-12-02.json', import.meta.url), 'utf8'));
  const reconciliation = JSON.parse(readFileSync(new URL('../docs/release/supabase-migration-reconciliation-2026-12-02.json', import.meta.url), 'utf8'));
  const migrationRoot = new URL('../supabase/migrations/', import.meta.url);
  const local = readdirSync(migrationRoot).filter((filename) => filename.endsWith('.sql')).sort().map((filename) => ({
    filename,
    sql_md5: createHash('md5').update(readFileSync(new URL(filename, migrationRoot))).digest('hex'),
  }));
  const result = reconcileMigrationFingerprints(snapshot.migrations, local, undefined, reconciliation.version_aliases);
  assert.equal(snapshot.migrations.length, 25);
  assert.match(snapshot.schema_observation.scope, /not a full schema dump/);
  assert.ok(snapshot.schema_observation.facts.some((item) => item.name === 'save_eyra_conversation_snapshot(text,jsonb,uuid)'));
  assert.deepEqual(result.status_counts, {
    EXACT_VERSION_AND_CONTENT_MATCH: 2,
    CONTENT_MATCH_VERSION_MISMATCH: 0,
    VERIFIED_SEMANTIC_EQUIVALENCE: 19,
    CONTENT_DIVERGENCE: 1,
    REMOTE_ONLY: 3,
    LOCAL_ONLY: 32,
    PENDING: 0,
    UNKNOWN: 0,
  });
  assert.equal(result.remote_history_verified, false);
  assert.equal(result.version_aliases_verified, 19);
  assert.equal(result.schema_equivalence_verified, false);
  assert.equal(result.remote_application_authorized, false);
});

test('CLI consumes the full reconciliation candidate and preserves fail-closed history status', () => {
  const snapshot = fileURLToPath(new URL('../docs/release/supabase-migration-reconciliation-2026-12-02.json', import.meta.url));
  const script = fileURLToPath(new URL('../scripts/check-remote-migration-history.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [script, snapshot], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  const report = JSON.parse(result.stdout);
  assert.equal(report.version_aliases_verified, 19);
  assert.equal(report.status_counts.VERIFIED_SEMANTIC_EQUIVALENCE, 19);
  assert.equal(report.status_counts.CONTENT_DIVERGENCE, 1);
  assert.equal(report.status_counts.REMOTE_ONLY, 3);
  assert.equal(report.remote_history_verified, false);
  assert.equal(report.remote_application_authorized, false);
  assert.match(report.source_observation.failure_message, /Remote migration versions not found/);
});

test('schema evidence detects missing, changed and unexpected catalog values', () => {
  assert.deepEqual(compareSchemaEvidence(
    { 'profiles.id.not_null': true, 'profiles.user_id.not_null': true, 'profiles.owner_check': 'id = user_id', 'profiles.policy': ['select', 'insert'] },
    { 'profiles.id.not_null': true, 'profiles.owner_check': 'id <> user_id', 'profiles.extra_policy': 'unexpected', 'profiles.policy': ['select', 'insert'] },
  ), {
    status: 'DIFFERENT',
    missing: ['profiles.user_id.not_null'],
    differing: ['profiles.owner_check'],
    unexpected: ['profiles.extra_policy'],
  });
  assert.equal(compareSchemaEvidence({}, {}).status, 'UNVERIFIED');
  assert.equal(compareSchemaEvidence({ value: { a: 1, b: 2 } }, { value: { b: 2, a: 1 } }).status, 'MATCH');
});

test('fingerprint report order does not depend on supplied inventory order', () => {
  const remote = [
    { version: '20261129163112', name: 'two', sql_md5: 'b'.repeat(32) },
    { version: '20261129163111', name: 'one', sql_md5: 'a'.repeat(32) },
  ];
  const local = [
    { filename: '20261129163112_two.sql', sql_md5: 'b'.repeat(32) },
    { filename: '20261129163111_one.sql', sql_md5: 'a'.repeat(32) },
  ];
  assert.deepEqual(reconcileMigrationFingerprints(remote, local), reconcileMigrationFingerprints([...remote].reverse(), [...local].reverse()));
});

test('CLI rejects malformed JSON without connecting to or mutating a database', () => {
  const directory = mkdtempSync(join(process.cwd(), '.eylo-migration-history-'));
  const input = join(directory, 'malformed.json');
  writeFileSync(input, '{');
  try {
    const script = fileURLToPath(new URL('../scripts/check-remote-migration-history.mjs', import.meta.url));
    const result = spawnSync(process.execPath, [script, input], { encoding: 'utf8' });
    assert.equal(result.status, 2);
    assert.match(result.stderr, /No database operation was attempted/);
    assert.doesNotMatch(result.stdout + result.stderr, /Connecting to database/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('CLI rejects a partially fingerprinted inventory rather than silently downgrading to version-only verification', () => {
  const directory = mkdtempSync(join(process.cwd(), '.eylo-migration-history-'));
  const input = join(directory, 'mixed-fingerprints.json');
  writeFileSync(input, JSON.stringify([
    { version: '20261129163111', name: 'index_uncovered_foreign_keys', sql_md5: 'a'.repeat(32) },
    { version: '20261129163112' },
  ]));
  try {
    const script = fileURLToPath(new URL('../scripts/check-remote-migration-history.mjs', import.meta.url));
    const result = spawnSync(process.execPath, [script, input], { encoding: 'utf8' });
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /No database operation was attempted/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('the 25-version reconciliation candidate resolves aliases, reclassifies prior entries and preserves pending exclusions', () => {
  const reconciliation = JSON.parse(readFileSync(new URL('../docs/release/supabase-migration-reconciliation-2026-12-02.json', import.meta.url), 'utf8'));
  const plan = JSON.parse(readFileSync(new URL('../supabase/migration-review-plan.json', import.meta.url), 'utf8'));
  assert.equal(reconciliation.remote_inventory.length, 25);
  assert.equal(reconciliation.status_counts.EXACT_VERSION_AND_CONTENT_MATCH
    + reconciliation.status_counts.CONTENT_MATCH_VERSION_MISMATCH
    + reconciliation.status_counts.VERIFIED_SEMANTIC_EQUIVALENCE
    + reconciliation.status_counts.CONTENT_DIVERGENCE
    + reconciliation.status_counts.REMOTE_ONLY, 25);
  assert.equal(reconciliation.status_counts.EXACT_VERSION_AND_CONTENT_MATCH
    + reconciliation.status_counts.CONTENT_MATCH_VERSION_MISMATCH
    + reconciliation.status_counts.VERIFIED_SEMANTIC_EQUIVALENCE
    + reconciliation.status_counts.CONTENT_DIVERGENCE
    + reconciliation.status_counts.LOCAL_ONLY, 44);
  assert.equal(reconciliation.version_aliases.length, 19);
  assert.equal(reconciliation.recovered_sql.entries, 4);
  assert.equal(reconciliation.recovered_sql.fingerprints_verified_against_remote_inventory, true);
  for (const recovered of reconciliation.recovered_sql.versions) {
    const remote = reconciliation.remote_inventory.find(item => item.remote_version === recovered.version);
    assert.equal(remote?.status, recovered.classification, recovered.version);
    assert.equal(remote?.remote_sql_md5, recovered.sql_md5, recovered.version);
  }
  const remoteVersions = new Set(reconciliation.remote_inventory.map(item => item.remote_version));
  const localAliasFiles = new Set();
  for (const alias of reconciliation.version_aliases) {
    assert.ok(remoteVersions.has(alias.remote_version), alias.remote_version);
    assert.equal(localAliasFiles.has(alias.local_filename), false, alias.local_filename);
    localAliasFiles.add(alias.local_filename);
    assert.equal(createHash('md5').update(readFileSync(new URL(`../supabase/migrations/${alias.local_filename}`, import.meta.url))).digest('hex'), alias.sql_md5, alias.local_filename);
  }
  const priorPending = reconciliation.prior_pending_inventory_reclassified;
  assert.equal(priorPending.entries.length, 8);
  assert.equal(priorPending.now_recorded_count, 2);
  assert.equal(priorPending.not_in_remote_history_count, 6);
  assert.deepEqual(priorPending.entries.filter(entry => entry.current_remote_version_record).map(entry => entry.version).sort(), ['20261129163111', '20261129163112']);
  const selected = new Set(plan.canonical_local_order);
  const exclusions = plan.files.map(file => file.name).filter(name => !selected.has(name)).sort();
  assert.deepEqual(exclusions, [
    '20260817090000_operational_services.sql',
    '20260817090500_security_hardening.sql',
    '20260817090600_analytics_rpc_boundary.sql',
    '20260817090700_analytics_smoke_verification.sql',
    '20260817091000_scheduled_monitoring.sql',
    '20261017090000_monitoring_discovery_uniqueness.sql',
  ]);
  assert.ok(selected.has('20261205090000_atomic_habit_series_deletion.sql'), 'habit deletion must be exercised in disposable replay');
  assert.equal(plan.remote_application_authorized, false);
  assert.equal(reconciliation.candidate_execution.remote_application_authorized, false);
});
