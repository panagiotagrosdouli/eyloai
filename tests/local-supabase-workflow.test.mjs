import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const workflow = readFileSync(new URL('../.github/workflows/eyra-schema-preflight.yml', import.meta.url), 'utf8');
const prepareReplay = readFileSync(new URL('../scripts/integration/prepare-local-supabase-project.mjs', import.meta.url), 'utf8');
const prepareUpgrade = readFileSync(new URL('../scripts/integration/prepare-local-migration-upgrade.mjs', import.meta.url), 'utf8');
const verifyReplay = readFileSync(new URL('../scripts/integration/verify-local-migration-replay.mjs', import.meta.url), 'utf8');

test('database CI pins Supabase CLI and runs only on an isolated GitHub Docker runner', () => {
  assert.match(workflow, /runs-on: ubuntu-24\.04/);
  assert.match(workflow, /version: 3\.4\.0/);
  assert.match(workflow, /supabase db reset --local --no-seed/);
  assert.match(workflow, /supabase db push --local --yes/);
  assert.match(workflow, /workflow_dispatch:/);
  assert.doesNotMatch(workflow, /supabase link|db push --remote|migration repair --remote/);
});

test('migration reset, upgrade, and ledger verification fail closed when remote refs are present', () => {
  for (const source of [prepareReplay, prepareUpgrade, verifyReplay]) {
    assert.match(source, /SUPABASE_ACCESS_TOKEN/);
    assert.match(source, /SUPABASE_PROJECT_REF/);
    assert.match(source, /RUNNER_TEMP/);
  }
  assert.match(prepareUpgrade, /db', 'reset', '--local'/);
  assert.match(verifyReplay, /supabase_migrations\.schema_migrations/);
});

test('backup acceptance uses synthetic data and keeps the backup in temporary runner storage', () => {
  assert.match(workflow, /eylo-synthetic-backup\.dump/);
  assert.match(workflow, /ephemeral-beta-backup-check/);
  assert.match(workflow, /pg_dump/);
  assert.match(workflow, /pg_restore/);
  assert.match(workflow, /trap 'rm -f "\$backup"' EXIT/);
  assert.doesNotMatch(workflow, /actions\/upload-artifact/);
});
