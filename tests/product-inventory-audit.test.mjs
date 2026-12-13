import test from 'node:test';
import assert from 'node:assert/strict';
import { auditProductInventory } from '../src/lib/product-inventory-audit.mjs';

const names = ['Tool A', 'Tool B'];
const routes = { public_routes: ['/'], private_routes: ['/a'] };
const a = { id: 1, name: names[0], source_files: ['a.js'], automated_test_files: ['a.test.mjs'], declared_routes: [{ path: '/a', source: 'a.js' }] };
const b = { id: 2, name: names[1], source_files: ['b.js'], automated_test_files: ['b.test.mjs'], declared_routes: [] };
const matrix = { ...routes, products: [a, b], auxiliary_routes: [{ path: '/', source: 'b.js', kind: 'platform', purpose: 'Public entry' }] };
const tracked = ['a.js', 'a.test.mjs', 'b.js', 'b.test.mjs'];

test('mapped inventory does not certify any product or release', () => {
  const r = auditProductInventory(matrix, routes, tracked, names);
  assert.equal(r.decision, 'INVENTORY_MAPPED');
  assert.equal(r.product_count, 2);
  assert.deepEqual(r.routes_without_product_mapping, ['/']);
  assert.deepEqual(r.unclassified_routes, []);
  assert.equal(r.auxiliary_route_count, 1);
  assert.ok(r.products.every(p => p.functional_acceptance === 'NOT_EVALUATED'));
  assert.equal(r.production_authorized, false);
  assert.equal(r.functional_acceptance_proven, false);
});
test('missing files, tests and invalid routes produce product-specific gaps', () => {
  const r = auditProductInventory({ ...matrix, products: [{ ...a, declared_routes: [{ path: '/missing', source: 'missing.js' }] }, { ...b, automated_test_files: [] }] }, routes, tracked.filter(x => x !== 'a.js'), names);
  assert.equal(r.decision, 'INVENTORY_GAPS');
  assert.deepEqual(r.products[0].missing_files, ['a.js', 'missing.js']);
  assert.deepEqual(r.products[0].unknown_routes, ['/missing']);
  assert.ok(r.products[1].gaps.includes('no test mapping'));
});
test('duplicate identities and stale route inventories cannot pass', () => {
  const r = auditProductInventory({ ...matrix, private_routes: [], products: [a, a] }, routes, tracked, names);
  assert.equal(r.decision, 'INVENTORY_GAPS');
  assert.ok(r.issues.some(x => x.includes('identity')));
  assert.ok(r.issues.some(x => x.includes('Route inventory drift')));
  assert.ok(r.products[1].gaps.includes('missing product mapping'));
});

test('unclassified routes and invalid auxiliary mappings cannot pass', () => {
  const cases = [
    [],
    [{ path: '/', source: 'missing.js', kind: 'platform', purpose: 'Public entry' }],
    [{ path: '/', source: 'b.js', kind: 'redirect', purpose: 'Alias', target: '/missing' }],
    [{ path: '/', source: 'b.js', kind: 'other', purpose: 'Unknown' }],
    [{ path: '/a', source: 'a.js', kind: 'platform', purpose: 'Conflicts with product' }],
  ];
  for (const auxiliary_routes of cases) {
    const result = auditProductInventory({ ...matrix, auxiliary_routes }, routes, tracked, names);
    assert.equal(result.decision, 'INVENTORY_GAPS');
    assert.deepEqual(result.unclassified_routes, ['/']);
  }
  const repeated = auditProductInventory({ ...matrix, auxiliary_routes: [...matrix.auxiliary_routes, ...matrix.auxiliary_routes] }, routes, tracked, names);
  assert.equal(repeated.decision, 'INVENTORY_GAPS');
  const redirect = auditProductInventory({ ...matrix, auxiliary_routes: [{ path: '/', source: 'b.js', kind: 'redirect', target: '/a', purpose: 'Alias' }] }, routes, tracked, names);
  assert.equal(redirect.decision, 'INVENTORY_MAPPED');
  assert.equal(redirect.functional_acceptance_proven, false);
});
