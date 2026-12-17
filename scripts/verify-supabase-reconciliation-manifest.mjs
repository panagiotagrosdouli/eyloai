import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Validate the historical ledger before interpreting any file name or digest.
const HISTORICAL_FINGERPRINT_FILE = 'supabase-applied-sql-fingerprints-2026-11-20.json';
const HISTORICAL_PROJECT_REF = 'kbzjngpzxpniaumlupaa';
const HISTORICAL_LOCAL_MIGRATION_COUNT = 33;
// This is the pending inventory of the dated reconciliation evidence, not the
// current migration list. Later migrations must not replace historical entries.
const HISTORICAL_PENDING_MIGRATIONS = new Set([
  '20261129163112_learning_lesson_progress_policy_qualification.sql',
  '20261129163111_index_uncovered_foreign_keys.sql',
  '20261128141000_eylo_api_token_events.sql',
  '20261128145000_scholarly_provider_coordination.sql',
  '20261128152000_auth_account_cascade_privileges.sql',
  '20261128170000_auth_account_cascade_key_reads.sql',
  '20261128180000_auth_cascade_skip_project_unlink.sql',
  '20261202120000_eyra_explicit_memory.sql',
]);
const MIGRATION_FILENAME = /^\d{8,14}_[a-z0-9_]+\.sql$/i;
const VERSION = /^\d{14}$/;
const MD5 = /^[a-f0-9]{32}$/i;
export function validateHistoricalReconciliationEvidence(manifest, fingerprints) {
  const errors = [];
  if (manifest?.prior_sql_fingerprint_manifest !== HISTORICAL_FINGERPRINT_FILE) errors.push('invalid_historical_fingerprint_path');
  if (manifest?.project_ref !== HISTORICAL_PROJECT_REF || fingerprints?.project_ref !== HISTORICAL_PROJECT_REF) errors.push('project_reference_mismatch');
  if (manifest?.observation_mode !== 'read_only' || manifest?.production_changes_made !== false
    || fingerprints?.version !== 1 || fingerprints?.remote_application_authorized !== false
    || fingerprints?.sql_text_comparison_only !== true) errors.push('unsafe_historical_evidence_scope');
  const versions = manifest?.applied_migration_versions;
  const items = fingerprints?.items;
  if (!Array.isArray(versions) || versions.length !== 19 || new Set(versions).size !== 19
    || versions.some(version => typeof version !== 'string' || !VERSION.test(version))) errors.push('invalid_applied_version_inventory');
  if (!Array.isArray(items) || items.length !== 19) return [...errors, 'invalid_fingerprint_inventory'];
  const remoteVersions = new Set();
  const localNames = new Set();
  let divergentCount = 0;
  for (const item of items) {
    if (!item || typeof item.remote_version !== 'string' || !VERSION.test(item.remote_version)
      || typeof item.remote_name !== 'string' || !/^[a-z0-9_]+$/i.test(item.remote_name)
      || typeof item.local_file !== 'string' || !MIGRATION_FILENAME.test(item.local_file)
      || typeof item.remote_md5 !== 'string' || !MD5.test(item.remote_md5)
      || !['exact_sql_match','divergent_sql_requires_review'].includes(item.classification)) {
      errors.push('invalid_fingerprint_record');
      continue;
    }
    if (remoteVersions.has(item.remote_version) || localNames.has(item.local_file)) errors.push('duplicate_fingerprint_mapping');
    remoteVersions.add(item.remote_version);
    localNames.add(item.local_file);
    if (item.classification === 'divergent_sql_requires_review') {
      divergentCount += 1;
      if (item.remote_version !== manifest?.prior_fingerprint_results?.divergence?.version
        || item.remote_name !== manifest?.prior_fingerprint_results?.divergence?.migration) errors.push('unexpected_historical_divergence');
    }
  }
  if (!Array.isArray(versions) || versions.some(version => !remoteVersions.has(version))) errors.push('fingerprint_version_inventory_mismatch');
  if (divergentCount !== 1 || manifest?.prior_fingerprint_results?.divergent_sql_matches !== 1
    || manifest?.prior_fingerprint_results?.exact_sql_matches !== 18) errors.push('invalid_historical_fingerprint_counts');
  return errors;
}

export function verifySupabaseReconciliationManifest(manifest, root) {
  const errors = [];
  const migrationsDir = resolve(root, 'supabase/migrations');
  // Never resolve an arbitrary manifest-supplied path.
  if (manifest?.prior_sql_fingerprint_manifest !== HISTORICAL_FINGERPRINT_FILE) return { valid: false, errors: ['invalid_historical_fingerprint_path'] };
  const fingerprintPath = resolve(root, 'docs/release', HISTORICAL_FINGERPRINT_FILE);
  const fingerprints = JSON.parse(readFileSync(fingerprintPath, 'utf8'));
  const historicalErrors = validateHistoricalReconciliationEvidence(manifest, fingerprints);
  if (historicalErrors.length) return { valid: false, errors: historicalErrors };
  const migrationFiles = readdirSync(migrationsDir).filter(file => file.endsWith('.sql')).sort();
  const pendingMigrations = manifest?.pending_local_migrations;
  if (manifest?.local_migration_files !== HISTORICAL_LOCAL_MIGRATION_COUNT) {
    return { valid: false, errors: ['invalid_historical_local_migration_count'] };
  }
  if (!Array.isArray(pendingMigrations)
    || pendingMigrations.length !== HISTORICAL_PENDING_MIGRATIONS.size
    || pendingMigrations.some(item => !HISTORICAL_PENDING_MIGRATIONS.has(item?.name))
    || new Set(pendingMigrations.map(item => item.name)).size !== HISTORICAL_PENDING_MIGRATIONS.size) {
    return { valid: false, errors: ['invalid_historical_pending_migration_inventory'] };
  }
  if (manifest?.schema_version !== 1) errors.push('invalid_schema_version');
  if (manifest?.project_ref !== fingerprints.project_ref) errors.push('project_reference_mismatch');
  // This file is a dated, read-only observation. Later local migrations are
  // expected and must not rewrite its historical counts or imply deployment.
  if (migrationFiles.length < manifest?.local_migration_files + pendingMigrations.length) errors.push('local_migration_count_decreased');

  // Current inventory is independently fingerprinted by the reviewed replay plan.
  const currentPlan = JSON.parse(readFileSync(resolve(root, 'supabase/migration-review-plan.json'), 'utf8'));
  const currentNames = new Set();
  for (const item of currentPlan.files || []) {
    if (!/^\d{8,14}_[a-z0-9_]+\.sql$/i.test(item.name) || currentNames.has(item.name)) {
      errors.push('invalid_current_migration_name');
      continue;
    }
    currentNames.add(item.name);
    if (!migrationFiles.includes(item.name)) {
      errors.push('missing_current_migration:' + item.name);
      continue;
    }
    if (createHash('sha256').update(readFileSync(resolve(migrationsDir, item.name))).digest('hex') !== item.sha256) errors.push('current_migration_hash_changed:' + item.name);
  }
  for (const name of migrationFiles) if (!currentNames.has(name)) errors.push('unreviewed_current_migration:' + name);
  if (currentPlan.remote_application_authorized !== false) errors.push('unsafe_current_remote_authorization');

  for (const item of pendingMigrations) {
    if (typeof item?.name !== 'string' || !/^\d{14}_[a-z0-9_]+\.sql$/i.test(item.name)) {
      errors.push('unsafe_pending_migration_name');
      continue;
    }
    if (item.applied_to_observed_project !== false) errors.push('pending_migration_marked_applied');
    if ((manifest?.applied_migration_versions || []).includes(item.name.slice(0, 14))) errors.push('pending_migration_in_applied_inventory');
    if (!migrationFiles.includes(item.name)) {
      errors.push('missing_pending_migration:' + item.name);
      continue;
    }
    const digest = createHash('sha256').update(readFileSync(resolve(migrationsDir, item.name))).digest('hex');
    if (digest !== item.sha256) errors.push('pending_migration_hash_changed:' + item.name);
  }

  let exact = 0;
  let divergent = 0;
  for (const item of fingerprints.items || []) {
    if (!migrationFiles.includes(item.local_file)) { errors.push('missing_local_migration:' + item.local_file); continue; }
    const file = resolve(migrationsDir, item.local_file);
    let digest = '';
    try { digest = createHash('md5').update(readFileSync(file)).digest('hex'); }
    catch { errors.push('missing_local_migration:' + item.local_file); continue; }
    if (digest === item.remote_md5.toLowerCase() && item.classification === 'exact_sql_match') exact += 1;
    else if (digest !== item.remote_md5.toLowerCase() && item.classification === 'divergent_sql_requires_review') divergent += 1;
    else errors.push('unexpected_local_sql_drift:' + item.local_file);
  }
  if (exact !== manifest?.prior_fingerprint_results?.exact_sql_matches) errors.push('exact_sql_match_count_changed');
  if (divergent !== manifest?.prior_fingerprint_results?.divergent_sql_matches) errors.push('divergent_sql_count_changed');
  const versions = manifest?.applied_migration_versions || [];
  if (versions.length !== 19 || new Set(versions).size !== versions.length || versions.some(version => !/^\d{14}$/.test(version))) errors.push('invalid_applied_version_inventory');
  if (manifest?.remote_public_table_count !== 34 || manifest?.remote_public_tables_with_rls_enabled !== 34) errors.push('observed_schema_snapshot_changed');
  if (manifest?.staging?.branch_status !== 'MIGRATIONS_FAILED' || manifest?.release_decision !== 'NO-GO') errors.push('unsafe_release_or_staging_status');
  return { valid: errors.length === 0, errors, local_migration_files: migrationFiles.length, pending_local_migrations: pendingMigrations.length, later_local_migrations: Math.max(0, migrationFiles.length - manifest.local_migration_files - pendingMigrations.length), prior_fingerprints_checked: exact + divergent, exact_sql_matches: exact, known_divergences: divergent };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
  const manifest = JSON.parse(readFileSync(resolve(root, 'docs/release/supabase-reconciliation-2026-11-28.json'), 'utf8'));
  const result = verifySupabaseReconciliationManifest(manifest, root);
  console.log(JSON.stringify(result));
  if (!result.valid) process.exitCode = 2;
}
