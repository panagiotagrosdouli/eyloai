import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { validateProductInventory } from '../scripts/validate-product-inventory.mjs';
import { PRODUCT_DESTINATIONS } from '../src/lib/product-destinations.mjs';

const { products } = JSON.parse(readFileSync('docs/release/current-product-acceptance-matrix.json', 'utf8'));

test('all 77 products match their registered hosts and checked-in structural report', () => {
  const result = execFileSync(process.execPath, ['scripts/generate-product-verification-report.mjs', '--check'], { encoding: 'utf8' });
  assert.match(result, /77 registry entries.*Hosted acceptance remains separate/);
});

test('missing, duplicate and unregistered destinations fail validation', () => {
  assert.throws(() => validateProductInventory(products.slice(1)), /Matrix must include/);
  assert.throws(() => validateProductInventory(products, PRODUCT_DESTINATIONS.slice(1)), /Registry must include/);
  assert.throws(() => validateProductInventory([products[1], ...products.slice(1)]), /duplicate/);
  assert.throws(() => validateProductInventory(products, [[1, products[0].name, 'missing-host'], ...PRODUCT_DESTINATIONS.slice(1)]), /directory or registry/);
});

test('a directory, absent file, traversal or empty list cannot count as coverage', () => {
  for (const change of [
    { source_files: ['src/pages'] },
    { automated_test_files: ['tests/missing-evidence.test.mjs'] },
    { source_files: ['src/../package.json'] },
    { declared_routes: [{ path: '/life', source: 'src/pages/missing.jsx' }] },
    { automated_test_files: [] },
  ]) {
    assert.throws(() => validateProductInventory([{ ...products[0], ...change }, ...products.slice(1)]), /file/);
  }
});
