import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8').replaceAll('\r\n', '\n');

test('PR workflows pin GitHub actions, match the local Node target and disable checkout credentials', () => {
  const version = read('.nvmrc').trim();
  assert.match(version, /^24\.\d+\.\d+$/);
  for (const name of ['build', 'eyra-schema-preflight', 'eylo-quality', 'quality', 'merge-eligibility']) {
    const yaml = read('.github/workflows/' + name + '.yml');
    const actions = [...yaml.matchAll(/uses: actions\/([\w-]+)@([^\s]+)/g)];
    assert.ok(actions.length >= 2, name);
    for (const [, action, revision] of actions) {
      assert.match(revision, /^[a-f0-9]{40}$/, name + ' ' + action);
    }
    const checkouts = actions.filter(([, action]) => action === 'checkout');
    assert.ok(checkouts.length > 0);
    assert.equal(checkouts.length, (yaml.match(/checkout@[^\n]+\n +with:\n +persist-credentials: false/g) || []).length);
    assert.ok(yaml.includes("node-version: '" + version + "'"));
  }
});

test('page failures avoid arbitrary diagnostic data and provide keyboard and slow-load recovery', () => {
  const boundary = read('src/components/system/RouteErrorBoundary.jsx');
  assert.match(boundary, /this\.title\.current\?\.focus\(\)/);
  assert.match(boundary, /tabIndex=\{-1\}/);
  assert.doesNotMatch(boundary, /errorName|error\??\.(?:message|name|stack)/);
  const app = read('src/App.jsx');
  assert.match(app, /motion-safe:animate-spin/);
  assert.match(app, /clearTimeout\(timer\)/);
  assert.match(app, /role="status" aria-live="polite"/);
  assert.match(app, /Reload page/);
});

test('all 77 product records resolve to directory hosts and nonempty source, migration and test files', async () => {
  const { PRODUCT_DESTINATIONS } = await import('../src/lib/product-destinations.mjs');
  const { DIRECTORY, toolHref } = await import('../src/lib/product-directory.mjs');
  const { products } = JSON.parse(read('docs/integration/product-matrix.json'));
  assert.equal(products.length, 77);
  assert.equal(PRODUCT_DESTINATIONS.length, 77);
  assert.deepEqual(products.map(p => p.id).sort((a, b) => a - b), Array.from({ length: 77 }, (_, i) => i + 1));
  // Embedded features have a host instead of their own page in the generated matrix.
  const embedded = new Map([
    [24, '/home?eyra=open'], [29, '/workspace/careers'], [30, '/tools/evidence-ledger'],
    [40, '/foryou'], [44, '/home'], [47, '/home?eyra=open'], [49, '/tools/reproducibility'], [74, '/projects'],
  ]);
  const checked = new Set();
  for (const product of products) {
    const { id, name, directory_slug: slug } = product;
    assert.deepEqual(PRODUCT_DESTINATIONS.find(row => row[0] === id), [id, name, slug]);
    const hosts = DIRECTORY.filter(item => item.slug === slug);
    assert.equal(hosts.length, 1, name);
    assert.match(toolHref(hosts[0]), /^\/(?!\/).+/, name);
    if (!product.frontend_routes.length) assert.equal(toolHref(hosts[0]), embedded.get(id), name);
    assert.ok(product.source_files.length && product.automated_test_files.length, name);
    for (const file of [...product.source_files, ...product.frontend_routes.map(route => route.source),
      ...product.migration_files, ...product.automated_test_files]) {
      assert.match(file, /^(?:src|api|server|tests|scripts|supabase)\/(?!.*\.\.)/, name);
      if (checked.has(file)) continue;
      assert.ok(read(file).trim(), name + ' references empty file ' + file);
      checked.add(file);
    }
  }
});

test('product quality exercises the full directory in addition to workflow fixtures', () => {
  const block = read('.github/workflows/quality.yml').split('      - name:').find(step => step.includes('run: npm run test:e2e:products'));
  assert.ok(block);
  assert.match(block, /EYLO_DIRECTORY_ROUTES: '1'/);
  assert.doesNotMatch(block, /continue-on-error/);
});
