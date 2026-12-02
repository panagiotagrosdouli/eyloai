import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { compareRemoteMigrationSnapshots } from '../scripts/integration/remote-migration-snapshot-drift.mjs';

const inventory = () => ({
  project_ref: 'a'.repeat(20),
  fingerprint_algorithm: 'md5',
  migrations: [
    { version: '20261129142801', name: 'recovered_snapshot', sql_md5: 'a'.repeat(32) },
    { version: '20261129143414', name: 'recovered_grant', sql_md5: 'b'.repeat(32) },
  ],
});
const copy = value => JSON.parse(JSON.stringify(value));

test('exact match is read-only and never authorizes hosted operations', () => {
  const expected = inventory();
  const observed = copy(expected);
  observed.migrations.reverse();
  observed.migrations[0].sql_md5 = 'B'.repeat(32);
  const result = compareRemoteMigrationSnapshots(expected, observed);
  assert.equal(result.status, 'UNCHANGED');
  assert.equal(result.unchanged, true);
  assert.deepEqual(result.added_versions, []);
  assert.equal(result.remote_application_authorized, false);
});

test('reports added, missing and changed migrations deterministically', () => {
  const expected = inventory();
  const observed = copy(expected);
  observed.migrations.shift();
  observed.migrations[0].sql_md5 = 'c'.repeat(32);
  observed.migrations.push({ version: '20261129144150', name: 'recovered_workspace', sql_md5: 'd'.repeat(32) });
  const result = compareRemoteMigrationSnapshots(expected, observed);
  assert.equal(result.status, 'DRIFT_DETECTED');
  assert.deepEqual(result.missing_versions, ['20261129142801']);
  assert.deepEqual(result.added_versions, ['20261129144150']);
  assert.deepEqual(result.changed_versions, [{ version: '20261129143414', fields: ['sql_md5'] }]);
  assert.equal(result.unchanged, false);
});

test('rejects wrong hosted project even when the fingerprints match', () => {
  const observed = inventory();
  observed.project_ref = 'b'.repeat(20);
  const result = compareRemoteMigrationSnapshots(inventory(), observed);
  assert.equal(result.status, 'WRONG_PROJECT');
  assert.equal(result.unchanged, false);
});

test('rejects incomplete, ambiguous or non-project-scoped evidence', () => {
  const base = inventory();
  for (const mutate of [
    value => { delete value.project_ref; },
    value => { value.migrations[1].sql_md5 = null; },
    value => { delete value.migrations[1].sql_md5; },
    value => { value.migrations.push({ ...value.migrations[0] }); },
    value => { value.migrations = []; },
    value => { value.fingerprint_algorithm = 'sha256'; },
  ]) {
    const candidate = copy(base);
    mutate(candidate);
    assert.throws(() => compareRemoteMigrationSnapshots(base, candidate));
  }
});

test('CLI returns 0 for equality, 1 for drift, 2 for invalid data without database access', () => {
  const directory = mkdtempSync(join(process.cwd(), '.eylo-snapshot-drift-'));
  const expected = join(directory, 'expected.json');
  const observed = join(directory, 'observed.json');
  const script = fileURLToPath(new URL('../scripts/check-remote-migration-snapshot-drift.mjs', import.meta.url));
  try {
    writeFileSync(expected, JSON.stringify(inventory()));
    writeFileSync(observed, JSON.stringify(inventory()));
    const same = spawnSync(process.execPath, [script, expected, observed], { encoding: 'utf8' });
    assert.equal(same.status, 0, same.stderr);
    assert.equal(JSON.parse(same.stdout).status, 'UNCHANGED');
    const drift = inventory();
    drift.migrations[0].name = 'renamed_snapshot';
    writeFileSync(observed, JSON.stringify(drift));
    const changed = spawnSync(process.execPath, [script, expected, observed], { encoding: 'utf8' });
    assert.equal(changed.status, 1, changed.stderr);
    assert.deepEqual(JSON.parse(changed.stdout).changed_versions, [{ version: '20261129142801', fields: ['name'] }]);
    writeFileSync(observed, '{');
    const invalid = spawnSync(process.execPath, [script, expected, observed], { encoding: 'utf8' });
    assert.equal(invalid.status, 2);
    assert.equal(invalid.stdout, '');
    assert.match(invalid.stderr, /No database operation was attempted/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
