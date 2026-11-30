import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findCredentialExposuresInFrontendBundle, privateCredentialFindings, unsafePublicEnvironmentVariables } from '../server/public-env.mjs';

const serviceJwt = role => `a.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.sig`;

test('service-role JWT is rejected under arbitrary VITE names and values are never returned', () => {
  const unsafe = unsafePublicEnvironmentVariables({
    VITE_RUNTIME_CONFIG: serviceJwt('service_role'),
    VITE_PUBLIC_ANALYTICS: `prefix ${serviceJwt('service_role')} suffix`,
    VITE_SUPABASE_ANON_KEY: 'sb_publishable_fixture',
  });
  assert.deepEqual(unsafe, ['VITE_PUBLIC_ANALYTICS', 'VITE_RUNTIME_CONFIG']);
  assert.equal(JSON.stringify(unsafe).includes('.sig'), false);
});

test('recognizes private credential formats without printing values', () => {
  const samples = [
    'sk-proj-1234567890abcdefghijklmnop', 'ghp_123456789012345678901234567890123456',
    'xoxb-123456789012-123456789012-123456789012-123456789012',
    'AKIA1234567890ABCDEF', 'SG.123456789012345678901234.123456789012345678901234567890123456789012345',
    '-----BEGIN PRIVATE KEY-----\nmaterial', 'https://service:password@db.example.test',
    'aws_secret_access_key=1234567890abcdef',
  ];
  for (const value of samples) assert.ok(privateCredentialFindings(value).length > 0);
});

test('frontend bundle scan reports credential labels and filenames, never values', () => {
  const secret = 'ghp_123456789012345678901234567890123456';
  const result = findCredentialExposuresInFrontendBundle({
    'assets/main.js': { type: 'chunk', code: `const token = '${secret}'` },
  });
  assert.deepEqual(result, [{ fileName: 'assets/main.js', findings: ['GitHub token'] }]);
  assert.equal(JSON.stringify(result).includes(secret), false);
});

test('legitimate public and publishable keys are preserved', () => {
  assert.deepEqual(unsafePublicEnvironmentVariables({
    VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fixture',
    VITE_STRIPE_PUBLISHABLE_KEY: 'pk_live_public_key_fixture',
    VITE_GOOGLE_MAPS_KEY: 'AIzaSyPublicBrowserKeyForRestrictedMaps',
    VITE_SUPABASE_ANON_KEY: serviceJwt('anon'),
  }), []);
});

test('private values in each Vite env file tier are rejected without echoing credentials', () => {
  for (const name of ['.env', '.env.local', '.env.production', '.env.production.local']) {
    const cwd = mkdtempSync(join(tmpdir(), 'eylo-env-'));
    const value = 'ghp_123456789012345678901234567890123456';
    try {
      writeFileSync(join(cwd, name), `VITE_CUSTOM_CONFIG=${value}\n`);
      const code = `import config from ${JSON.stringify(new URL('../vite.config.js', import.meta.url).href)}; config({ mode: 'production' });`;
      const result = spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd, env: Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('VITE_'))), encoding: 'utf8' });
      assert.notEqual(result.status, 0, name);
      assert.match(result.stderr, /VITE_CUSTOM_CONFIG/);
      assert.equal(result.stderr.includes(value), false);
    } finally { rmSync(cwd, { recursive: true, force: true }); }
  }
});
