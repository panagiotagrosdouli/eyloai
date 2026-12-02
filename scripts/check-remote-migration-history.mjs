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
    const entries = Array.isArray(remote) ? remote : remote?.migrations;
    const directory = new URL('../supabase/migrations/', import.meta.url);
    const names = (await readdir(directory)).filter(name => name.endsWith('.sql')).sort();
    const hasFingerprints = Array.isArray(entries) && entries.length > 0
      && entries.every(item => item && typeof item === 'object' && typeof item.sql_md5 === 'string');
    const local = hasFingerprints
      ? await Promise.all(names.map(async (filename) => ({
        filename,
        sql_md5: createHash('md5').update(await readFile(new URL(filename, directory))).digest('hex'),
      })))
      : names;
    const result = hasFingerprints
      ? reconcileMigrationFingerprints(entries, local, remote?.schema_evidence)
      : compareMigrationHistory(entries, local);
    if (hasFingerprints && !Array.isArray(remote)) {
      result.source_observation = {
        project_ref: remote.project_ref || null,
        retrieved_on_utc_date: remote.retrieved_on_utc_date || null,
        failure_run: remote.failure_run || null,
        failure_message: remote.failure_message || null,
        schema_observation: remote.schema_observation || null,
      };
    }
    console.log(JSON.stringify(result, null, 2));
    if (!result.remote_history_verified) process.exitCode = 1;
  } catch {
    console.error('Migration version comparison failed. No database operation was attempted.');
    process.exitCode = 2;
  }
}
