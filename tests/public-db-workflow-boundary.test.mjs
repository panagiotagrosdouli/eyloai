import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
test('database CI output boundary captures both streams and retains failure status', () => {
  const windows = process.platform === 'win32';
  const bash = windows ? (process.env.EYLO_TEST_BASH || 'C:/Program Files/Git/bin/bash.exe') : 'bash';
  const node = windows ? process.execPath.replaceAll('\\', '/') : process.execPath;
  const result = spawnSync(bash, ['-c', 'set -o pipefail; ( set -euo pipefail; printf "private stdout\\n"; printf "ERROR: 23503: private stderr\\n" >&2; exit 17 ) 2>&1 | "$1" scripts/integration/print-local-auth-failure.mjs', 'eylo', node], { cwd: root, encoding: 'utf8' });
  assert.ifError(result.error);
  assert.equal(result.status, 17);
  assert.equal(result.stderr, '');
  assert.equal(result.stdout, 'Disposable Auth/PostgreSQL diagnostics (metadata only):\nSQLSTATE 23503: 1\n');
});
test('database workflow execution blocks use the metadata-only output boundary', () => {
  for (const path of ['.github/workflows/eyra-schema-preflight.yml', '.github/workflows/eylo-quality.yml']) {
    const source = readFileSync(new URL('../' + path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    const blocks = source.split(/^      - name: /m);
    const relevant = blocks.filter(block => /run:/.test(block) && /(?:test-local-postgres\.py|supabase (?:start|stop|db|init)|docker (?:exec|logs)|scripts\/integration\/)/.test(block));
    assert.ok(relevant.length >= 3);
    for (const block of relevant) {
      if (block.includes('Export local-only service endpoints')) {
        assert.match(block, /run: \|\n\s+set -o pipefail\n\s+node scripts\/integration\/export-local-supabase-env\.mjs/);
        continue;
      }
      assert.match(block, /2>&1 \| node ["$]*|\| node scripts\/integration\/print-local-auth-failure\.mjs/);
      assert.match(block, /print-local-auth-failure\.mjs/);
    }
  }
});

test('local migration upgrade fixture receives validated service endpoints before seeding', () => {
  const source = readFileSync(new URL('../.github/workflows/eyra-schema-preflight.yml', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const baseline = source.indexOf('node scripts/integration/prepare-local-migration-upgrade.mjs');
  const firstExport = source.indexOf('node scripts/integration/export-local-supabase-env.mjs');
  const seed = source.indexOf('node scripts/integration/seed-local-migration-upgrade-fixture.mjs');
  const upgrade = source.indexOf('supabase db push --local --yes');
  const verify = source.indexOf('node scripts/integration/verify-local-migration-upgrade-fixture.mjs');
  const refresh = source.lastIndexOf('node scripts/integration/export-local-supabase-env.mjs');
  assert.ok(baseline >= 0 && baseline < firstExport && firstExport < seed && seed < upgrade && upgrade < verify && verify < refresh);
});
