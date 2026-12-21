import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

test('read-only EYRA schema preflight jobs do not persist checkout credentials', () => {
  const workflow = read('.github/workflows/eyra-schema-preflight.yml');
  assert.equal((workflow.match(/uses: actions\/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7\.0\.1/g) || []).length, 2);
  assert.equal((workflow.match(/persist-credentials: false/g) || []).length, 2);
});

test('public production smoke does not persist checkout credentials', () => {
  const workflow = read('.github/workflows/public-production-smoke.yml');
  assert.match(workflow, /- uses: actions\/checkout@v4\n        with:\n          persist-credentials: false/);
});

test('Dependabot isolates breaking npm upgrades and retains ESLint peer compatibility', () => {
  const config = read('.github/dependabot.yml');
  for (const dependency of ['react', 'react-dom', 'react-leaflet', 'eslint', '"@eslint/js"']) {
    assert.ok(config.includes('dependency-name: ' + dependency + '\\n        update-types:\\n          - version-update:semver-major'.replaceAll('\\n', '\n')), dependency);
  }
  for (const group of ['production-dependencies', 'development-dependencies']) {
    assert.match(config, new RegExp(group + ':\\s+dependency-type: (?:production|development)\\s+update-types:\\s+- minor\\s+- patch'));
  }
  assert.match(config, /package-ecosystem: github-actions/);
});

test('queue proposal changes trigger the disposable PostgreSQL concurrency and permission check', () => {
  const workflow = read('.github/workflows/eyra-schema-preflight.yml');
  const triggers = workflow.split('permissions:')[0];
  const disposable = workflow.split('  disposable-postgres-preflight:\n')[1].split('  full-local-supabase-acceptance:')[0];
  assert.match(triggers, /- 'docs\/eyra-queue-schema-proposal\.sql'/);
  assert.match(triggers, /- 'scripts\/integration\/test-eyra-queue-postgres\.py'/);
  const step = disposable.split('      - name: Verify the queue schema proposal and concurrent claim in disposable PostgreSQL\n')[1];
  assert.ok(step);
  assert.match(step, /timeout-minutes: 5/);
  assert.match(step, /set -o pipefail/);
  assert.match(step, /set -euo pipefail/);
  assert.match(step, /python3 scripts\/integration\/test-eyra-queue-postgres\.py/);
  assert.match(step, /print-local-auth-failure\.mjs/);
  assert.doesNotMatch(step, /continue-on-error|if:|supabase link|--remote/);
  assert.match(workflow, /permissions:\n  contents: read/);
});
