import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const project = path.resolve(process.env.LOCAL_SUPABASE_PROJECT_DIR || '');
const runnerTemp = path.resolve(process.env.RUNNER_TEMP || '');
if (!runnerTemp || !project.startsWith(`${runnerTemp}${path.sep}`) || project === runnerTemp) {
  throw new Error('Migration replay verification requires a disposable child project under RUNNER_TEMP.');
}
for (const key of ['SUPABASE_ACCESS_TOKEN', 'SUPABASE_PROJECT_REF', 'SUPABASE_DB_PASSWORD', 'SUPABASE_URL']) {
  if (process.env[key]) throw new Error(`Remote Supabase variable ${key} is forbidden in local replay verification.`);
}

const manifestPath = path.join(project, 'reviewed-migration-replay.json');
const replay = JSON.parse(await readFile(manifestPath, 'utf8'));
assert.ok(Array.isArray(replay) && replay.length > 0, 'reviewed replay manifest must list migrations');
const expected = replay.map(row => row.version);
assert.ok(expected.every(version => /^\d{14}$/.test(version)), 'migration versions must be timestamp-shaped');
assert.deepEqual(expected, [...expected].sort(), 'reviewed migrations must be ordered');

const container = `supabase_db_${path.basename(project)}`;
const actual = execFileSync('docker', [
  'exec', container, 'psql', '-X', '-U', 'postgres', '-d', 'postgres', '-qAt', '-v', 'ON_ERROR_STOP=1',
  '-c', 'select version from supabase_migrations.schema_migrations order by version',
], { encoding: 'utf8' }).trim().split('\n').filter(Boolean);
assert.deepEqual(actual, expected, 'disposable database migration history must match the complete reviewed replay manifest exactly');
console.log(`PASS: ${actual.length} reviewed migrations were replayed in order into the isolated local database.`);
