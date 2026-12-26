import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { buildDashboard, generateDashboard } from '../scripts/generate-eylo-ultimate-dashboard.mjs';
import { loadEnvironmentManifest, missingRequiredConfiguration } from '../server/environment-manifest.mjs';

test('canonical source coverage cannot award acceptance or credit a phase', async () => {
  await generateDashboard(true);
  const files = await buildDashboard();
  const { products } = JSON.parse(files['eylo-product-readiness-matrix.json']);
  const progress = JSON.parse(files['eylo-phase-progress.json']);
  assert.equal(new Set(products.map(row => row.id)).size, 77);
  assert.equal(progress.not_run, 77);
  assert.equal(progress.accepted, 0);
  assert.equal(progress.sections.length, 44);
  assert.equal(progress.phases.length, 12);
  for (const item of [...progress.sections, ...progress.phases]) assert.equal(item.status, 'UNVERIFIED');
  const dir = 'supabase/migrations/';
  const sql = readdirSync(dir).filter(p => p.endsWith('.sql')).map(p => readFileSync(dir + p, 'utf8')).join('\n').toLowerCase();
  for (const row of products) {
    for (const key of ['route', 'ui_entry', 'authentication', 'scope_and_gaps', 'blockers', 'required_tests', 'automated_test_files']) {
      assert.ok(row[key]?.length, row.id + ' ' + key);
    }
    for (const rpc of row.mapped_rpcs) assert.ok(sql.includes(rpc), rpc);
    assert.equal(row.acceptance, 'NOT_RUN');
    assert.ok(files['EYLO-77-PRODUCT-VERIFICATION.md'].includes('| ' + row.id + ' | ' + row.name + ' | ' + row.route + ' |'));
  }
});

test('server fallback cannot hide absent browser configuration or blank values', async () => {
  const manifest = await loadEnvironmentManifest();
  const env = { SUPABASE_URL: 'fixture', SUPABASE_SERVICE_ROLE_KEY: 'fixture', VITE_SUPABASE_URL: ' ' };
  assert.deepEqual(missingRequiredConfiguration(manifest, env).sort(), ['VITE_SUPABASE_ANON_KEY', 'VITE_SUPABASE_URL']);
  assert.deepEqual(missingRequiredConfiguration(manifest, { ...env, VITE_SUPABASE_URL: 'fixture', VITE_SUPABASE_ANON_KEY: 'fixture' }), []);
});
