import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const workflow = readFileSync(new URL('../.github/workflows/build.yml', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const imports = workflow.split('  imports:\n')[1].split('  build:\n')[0];
const build = workflow.split('  build:\n')[1];

test('imports uses credential-free checkout and explicit Node version before validation', () => {
  assert.match(imports, /uses: actions\/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7\.0\.1\n        with:\n          persist-credentials: false/);
  assert.match(imports, /uses: actions\/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7\.2\.0\n        with:\n          node-version: '24\.24\.0'/);
  assert.ok(imports.indexOf('uses: actions/checkout') < imports.indexOf('uses: actions/setup-node'));
  assert.ok(imports.indexOf('uses: actions/setup-node') < imports.indexOf('run: node scripts/check-local-imports.mjs'));
  assert.doesNotMatch(imports, /GH_TOKEN|tarball\/|continue-on-error/);
});

test('build still requires successful imports and propagates build failure', () => {
  assert.match(build, /needs: imports/);
  assert.match(build, /run: npm ci --no-audit --no-fund/);
  assert.match(build, /npm run build > build.log 2>&1/);
  assert.match(build, /exit "\$status"/);
  assert.doesNotMatch(build, /continue-on-error|if: always\(\)/);
  assert.match(workflow, /permissions:\n  contents: read/);
});
