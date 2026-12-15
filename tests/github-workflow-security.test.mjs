import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('read-only EYRA schema preflight jobs do not persist checkout credentials', () => {
  const workflow = read('.github/workflows/eyra-schema-preflight.yml');
  assert.equal((workflow.match(/uses: actions\/checkout@v4/g) || []).length, 2);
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
