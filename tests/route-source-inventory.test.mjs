import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { extractRouteSourceInventory, auditRouteSourceBindings } from '../src/lib/route-source-inventory.mjs';

test('static inventory covers actual public and private paths without counting catchall routes', async () => {
  const source = await readFile('src/App.jsx', 'utf8');
  const routes = extractRouteSourceInventory(source);
  assert.ok(routes.public_routes.length >= 10);
  assert.ok(routes.private_routes.length >= 40);
  for (const path of ['/', '/login', '/register', '/contact', '/careers', '/company/:section']) {
    assert.ok(routes.public_routes.includes(path), `Expected public route: ${path}`);
  }
  for (const path of ['/home', '/library', '/projects/:id', '/documents/:id', '/learn', '/research-gaps']) {
    assert.ok(routes.private_routes.includes(path), `Expected private route: ${path}`);
  }
  assert.equal(routes.public_routes.includes('/*'), false);
  assert.equal(routes.private_routes.includes('*'), false);
  assert.equal(new Set(routes.public_routes).size, routes.public_routes.length);
  assert.equal(new Set(routes.private_routes).size, routes.private_routes.length);
});

test('route scanner fails closed if security routing architecture changes', async () => {
  const source = await readFile('src/App.jsx', 'utf8');
  assert.throws(
    () => extractRouteSourceInventory(source.replace('<Route element={<ProtectedRoute />}>', '<Route element={<OtherBoundary />}>')),
    /routing architecture changed/i,
  );
  assert.throws(() => extractRouteSourceInventory(null), /Routing source/);
});

test('canonical mappings match actual imported route components and redirect targets', async () => {
  const source = await readFile('src/App.jsx', 'utf8');
  const matrix = JSON.parse(await readFile('docs/release/current-product-acceptance-matrix.json', 'utf8'));
  const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);
  const routes = extractRouteSourceInventory(source);
  const result = auditRouteSourceBindings(source, matrix, tracked, routes);
  assert.deepEqual(result.issues, []);
  assert.equal(result.checked_routes, new Set([...routes.public_routes, ...routes.private_routes]).size);
  const search = matrix.products.find(row => row.id === 36).declared_routes.find(route => route.path === '/search');
  search.source = 'src/pages/Home.jsx';
  assert.ok(auditRouteSourceBindings(source, matrix, tracked, routes).issues.includes('Product 36 route source mismatch: /search'));
  search.source = 'src/pages/PublicDiscovery.jsx';
  const alias = matrix.auxiliary_routes.find(route => route.path === '/future');
  alias.target = '/home';
  assert.ok(auditRouteSourceBindings(source, matrix, tracked, routes).issues.includes('Auxiliary route source mismatch: /future'));
});

test('unexpected route syntax and conflicting duplicate bindings require review', async () => {
  const source = await readFile('src/App.jsx', 'utf8');
  const matrix = JSON.parse(await readFile('docs/release/current-product-acceptance-matrix.json', 'utf8'));
  const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);
  const routes = extractRouteSourceInventory(source);
  const multiline = source.replace('<Route path="/search" element={<PublicDiscovery />} />', '<Route path="/search"\n element={<PublicDiscovery />} />');
  assert.ok(auditRouteSourceBindings(multiline, matrix, tracked, routes).issues.includes('Unrecognized route declaration; manual source review required.'));
  const conflicting = source.replace('<Route path="/login" element={<Login />} />', '<Route path="/login" element={<Register />} />');
  assert.ok(auditRouteSourceBindings(conflicting, matrix, tracked, routes).issues.includes('Conflicting route bindings: /login'));
});
