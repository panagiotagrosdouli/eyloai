import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { compareMigrationHistory, reconcileMigrationFingerprints } from './integration/migration-history-diff.mjs';

// Operator supplies an exported, reviewed migration inventory with optional SQL fingerprints.
// No project credentials, network or database connection is used.
const input = process.argv[2];
if (!input || process.argv.length !== 3) {
  console.error('Usage: node scripts/check-remote-migration-history.mjs path/to/remote-migration-inventory.json');
  process.exitCode = 2;
} else {
  try {
    const remote = JSON.parse(await readFile(input, 'utf8'));
    const entries = Array.isArray(remote) ? remote : remote?.migrations || (Array.isArray(remote?.remote_inventory)
      ? remote.remote_inventory.map((item) => ({
        version: item.remote_version,
        name: item.remote_name,
        sql_md5: item.remote_sql_md5,
      }))
      : undefined);
    const directory = new URL('../supabase/migrations/', import.meta.url);
    const names = (await readdir(directory)).filter(name => name.endsWith('.sql')).sort();
    const fingerprintFieldCount = Array.isArray(entries)
      ? entries.filter(item => item && typeof item === 'object' && Object.hasOwn(item, 'sql_md5')).length
      : 0;
    if (fingerprintFieldCount > 0 && fingerprintFieldCount !== entries.length) {
      throw new Error('Mixed fingerprint coverage cannot be downgraded to a version-only comparison.');
    }
    // Present-but-invalid fingerprints must be validated by the strict content matcher.
    const hasFingerprints = fingerprintFieldCount > 0;
    const local = hasFingerprints
      ? await Promise.all(names.map(async (filename) => ({
        filename,
        sql_md5: createHash('md5').update(await readFile(new URL(filename, directory))).digest('hex'),
      })))
      : names;
    const result = hasFingerprints
      ? reconcileMigrationFingerprints(
        entries,
        local,
        remote?.schema_evidence,
        remote?.version_aliases,
      )
      : compareMigrationHistory(entries, local);
    if (hasFingerprints && !Array.isArray(remote)) {
      const observation = remote?.source_observation || remote;
      result.source_observation = {
        project_ref: observation?.project_ref || null,
        retrieved_on_utc_date: observation?.retrieved_on_utc_date || null,
        failure_run: observation?.failure_run || null,
        failure_message: observation?.failure_message || null,
        schema_observation: observation?.schema_observation || null,
      };
    }
    console.log(JSON.stringify(result, null, 2));
    if (!result.remote_history_verified) process.exitCode = 1;
  } catch {
    console.error('Migration version comparison failed. No database operation was attempted.');
    process.exitCode = 2;
  }
}
