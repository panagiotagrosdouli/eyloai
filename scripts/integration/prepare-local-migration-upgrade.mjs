import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const project = path.resolve(process.env.LOCAL_SUPABASE_PROJECT_DIR || '');
const runnerTemp = path.resolve(process.env.RUNNER_TEMP || '');
if (!runnerTemp || !project.startsWith(`${runnerTemp}${path.sep}`) || project === runnerTemp) {
  throw new Error('Migration upgrade testing requires a disposable child project under RUNNER_TEMP.');
}
for (const key of ['SUPABASE_ACCESS_TOKEN', 'SUPABASE_PROJECT_REF', 'SUPABASE_DB_PASSWORD', 'SUPABASE_URL']) {
  if (process.env[key]) throw new Error(`Remote Supabase variable ${key} is forbidden in local upgrade testing.`);
}
try {
  await readFile(path.join(project, 'supabase/.temp/project-ref'));
  throw new Error('The local project must remain unlinked during upgrade testing.');
} catch (error) {
  if (error?.code !== 'ENOENT') throw error;
}

const replay = JSON.parse(await readFile(path.join(project, 'reviewed-migration-replay.json'), 'utf8'));
assert.ok(replay.length >= 5, 'upgrade replay needs at least five reviewed migrations');
const target = replay.length - 4;
const baseline = replay[target];
const reset = spawnSync('supabase', [
  'db', 'reset', '--local', '--version', baseline.version, '--no-seed',
], { cwd: project, encoding: 'utf8', env: { ...process.env } });
if (reset.stdout) process.stdout.write(reset.stdout);
if (reset.stderr) process.stderr.write(reset.stderr);
if (reset.error) throw reset.error;
if (reset.status !== 0) throw new Error('Disposable Supabase could not reset to the reviewed pre-upgrade migration version.');

const container = `supabase_db_${path.basename(project)}`;
const actual = execFileSync('docker', [
  'exec', container, 'psql', '-X', '-U', 'postgres', '-d', 'postgres', '-qAt', '-v', 'ON_ERROR_STOP=1',
  '-c', 'select version from supabase_migrations.schema_migrations order by version',
], { encoding: 'utf8' }).trim().split('\n').filter(Boolean);
assert.deepEqual(actual, replay.slice(0, target + 1).map(row => row.version), 'upgrade baseline history must match the reviewed prefix');
console.log(`PASS: disposable database is at reviewed baseline ${baseline.version} with ${actual.length} earlier migrations applied.`);
