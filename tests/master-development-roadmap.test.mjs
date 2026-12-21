import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  MASTER_DEVELOPMENT_ROADMAP,
  MASTER_ROADMAP_TOTAL,
  MASTER_ROADMAP_STORAGE_VERSION,
  masterRoadmapStorageKey,
  normalizeMasterRoadmapProgress,
  readMasterRoadmapProgress,
  writeMasterRoadmapProgress,
} from '../src/lib/master-development-roadmap.mjs';
import { buildProductEngineeringStatusSnapshot, ENGINEERING_STATUS_LEVELS } from '../src/lib/product-engineering-status.mjs';
import { getWorkspaceNavigation } from '../src/lib/navigation/workspace-navigation.mjs';

function storage() {
  const values = new Map();
  return {
    values,
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
}

test('roadmap exposes six categories and 30 distinct manually tracked criteria', () => {
  const ids = MASTER_DEVELOPMENT_ROADMAP.flatMap(category => category.items.map(item => item.id));
  assert.equal(MASTER_DEVELOPMENT_ROADMAP.length, 6);
  assert.equal(MASTER_ROADMAP_TOTAL, 30);
  assert.equal(new Set(ids).size, 30);
});

test('engineering status snapshot uses explicit inventory evidence, not source-file presence', () => {
  const matrix = JSON.parse(readFileSync(new URL('../docs/integration/product-matrix.json', import.meta.url), 'utf8'));
  const snapshot = buildProductEngineeringStatusSnapshot(matrix);
  assert.equal(snapshot.productCount, 77);
  const projected = buildProductEngineeringStatusSnapshot({
    internal: 'private build metadata',
    products: [{ id: 1, name: 'One', internal: 'private build metadata',
      frontend_routes: [{ path: '/life', source: 'Life.jsx', internal: 'private build metadata' }] }],
  });
  assert.deepEqual(projected.products[0].frontendRoutes, [{ path: '/life', source: 'Life.jsx' }]);
  assert.ok(!JSON.stringify(projected).includes('private build metadata'));
  assert.deepEqual(ENGINEERING_STATUS_LEVELS, [
    'NOT STARTED', 'IN DEVELOPMENT', 'IMPLEMENTED', 'LOCALLY VERIFIED', 'CI VERIFIED', 'MERGED', 'STAGING VERIFIED', 'PRODUCTION VERIFIED', 'BLOCKED',
  ]);
  assert.equal(snapshot.products[0].name, 'EYLO Life');
  assert.equal(snapshot.products[0].latestValidatedCommit, matrix.products[0].automated_test_source_commit);
  assert.equal(snapshot.products[0].pullRequestStatus, 'UNVERIFIED — live GitHub state must be refreshed');
  assert.equal(snapshot.products[0].status, 'BLOCKED');
  assert.ok(snapshot.products[0].blockers.length > 0);
  assert.equal(buildProductEngineeringStatusSnapshot({ products: [{ id: '1', name: 'invalid' }] }), null);
  assert.equal(buildProductEngineeringStatusSnapshot({ products: [{ id: 1, name: 'Future product', status: 'Not implemented', known_blockers: [] }] }).products[0].status, 'NOT STARTED');
});

test('progress is stored separately for each account and malformed values are ignored', () => {
  const local = storage();
  const [first, second] = MASTER_DEVELOPMENT_ROADMAP[0].items;
  assert.notEqual(masterRoadmapStorageKey('account-a'), masterRoadmapStorageKey('account-b'));
  assert.equal(writeMasterRoadmapProgress(local, 'account-a', [first.id, second.id, first.id, 'unknown']), true);
  assert.deepEqual(readMasterRoadmapProgress(local, 'account-a'), [first.id, second.id]);
  assert.deepEqual(readMasterRoadmapProgress(local, 'account-b'), []);
  local.setItem(masterRoadmapStorageKey('account-b'), '{bad json');
  assert.deepEqual(readMasterRoadmapProgress(local, 'account-b'), []);
  assert.deepEqual(normalizeMasterRoadmapProgress({ version: MASTER_ROADMAP_STORAGE_VERSION + 1, completedItemIds: [first.id] }), []);
});

test('unavailable storage is reported without exposing an unscoped key', () => {
  assert.equal(masterRoadmapStorageKey('  '), null);
  assert.deepEqual(readMasterRoadmapProgress(null, 'account-a'), []);
  assert.equal(writeMasterRoadmapProgress(null, 'account-a', []), false);
});

test('roadmap is authenticated, navigable and manual instead of GitHub-derived', () => {
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
  const page = readFileSync(new URL('../src/pages/MasterDevelopmentRoadmap.jsx', import.meta.url), 'utf8');
  const nav = readFileSync(new URL('../src/components/layout/AppLayout.jsx', import.meta.url), 'utf8');
  assert.ok(app.indexOf('<Route element={<ProtectedRoute />}') < app.indexOf('<Route element={<AppLayout />}'));
  assert.match(app, /<Route path="\/roadmap" element={<MasterDevelopmentRoadmap \/>} \/>/);
  assert.match(page, /never reads GitHub status or marks work complete automatically/);
  assert.match(page, /Historical inventory — refresh before relying on these statuses/);
  assert.match(page, /latest validated commit below means the inventory’s test-source commit/);
  assert.match(page, /type="checkbox"/);
  assert.match(nav, /path: '\/roadmap'/);
  assert.equal(getWorkspaceNavigation('/roadmap').crumbs.at(-1).label, 'Master roadmap');
});
