import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { findCredentialExposuresInFrontendBundle, privateCredentialFindings, unsafePublicEnvironmentVariables } from '../server/public-env.mjs';

const serviceJwt = role => 'a.' + Buffer.from(JSON.stringify({ role })).toString('base64url') + '.sig';

test('service-role JWT is rejected under arbitrary VITE names without returning values', () => {
  const anonJwt = serviceJwt('anon');
  const serviceRoleJwt = serviceJwt('service_role');
  const unsafe = unsafePublicEnvironmentVariables({
    VITE_RUNTIME_CONFIG: serviceRoleJwt,
    VITE_PUBLIC_ANALYTICS: 'prefix ' + anonJwt + ' and ' + serviceRoleJwt + ' suffix',
    VITE_SUPABASE_ANON_KEY: 'sb_publishable_fixture',
  });
  assert.deepEqual(unsafe, ['VITE_PUBLIC_ANALYTICS', 'VITE_RUNTIME_CONFIG']);
  assert.equal(JSON.stringify(unsafe).includes('.sig'), false);
});

test('recognizes private credential formats without printing values', () => {
  const samples = [
    'sk-proj-1234567890abcdefghijklmnop',
    'ghp_123456789012345678901234567890123456',
    'xoxb-123456789012-123456789012-123456789012-123456789012',
    'AKIA1234567890ABCDEF',
    'SG.123456789012345678901234.123456789012345678901234567890123456789012345',
    'GOCSPX-Abcdefghijklmnopqrstuvwxyz0123456789',
    'npm_123456789012345678901234567890123456',
    'pypi-AgEIcHlwaS5vcmcCJGE12345678901234567890',
    'hf_123456789012345678901234567890123456',
    'dop_v1_' + 'a'.repeat(64),
    'vercel_123456789012345678901234567890',
    'xapp-12345678901234567890-12345678901234567890',
    '-----BEGIN PRIVATE KEY-----\nmaterial',
    'https://service:password@db.example.test',
    'aws_secret_access_key=1234567890abcdef',
  ];
  for (const value of samples) assert.ok(privateCredentialFindings(value).length > 0);
});

test('frontend bundle scan reports only credential labels and filenames', () => {
  const secret = 'ghp_123456789012345678901234567890123456';
  const found = findCredentialExposuresInFrontendBundle({
    'assets/main.js': { type: 'chunk', code: "const token = '" + secret + "'" },
  });
  assert.deepEqual(found, [{ fileName: 'assets/main.js', findings: ['GitHub token'] }]);
  assert.equal(JSON.stringify(found).includes(secret), false);
});

test('preserves public and publishable key formats', () => {
  assert.deepEqual(unsafePublicEnvironmentVariables({
    VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fixture',
    VITE_STRIPE_PUBLISHABLE_KEY: 'pk_live_public_key_fixture',
    VITE_GOOGLE_MAPS_KEY: 'AIzaSyPublicBrowserKeyForRestrictedMaps',
    VITE_SUPABASE_ANON_KEY: serviceJwt('anon'),
  }), []);
});

test('rejects credentials in every standard loaded env file tier without echoing values', () => {
  const tiers = [
    ['.env', 'production'], ['.env.local', 'production'],
    ['.env.production', 'production'], ['.env.production.local', 'production'],
    ['.env.development', 'development'], ['.env.development.local', 'development'],
    ['.env.test', 'test'], ['.env.test.local', 'test'],
  ];
  for (const [name, mode] of tiers) {
    const cwd = mkdtempSync(join(process.cwd(), '.tmp-eylo-public-env-'));
    const secret = name.includes('development') ? serviceJwt('service_role') : 'ghp_123456789012345678901234567890123456';
    try {
      writeFileSync(join(cwd, name), 'VITE_CUSTOM_CONFIG=' + secret + '\n');
      const configUrl = new URL('../vite.config.js', import.meta.url).href;
      const code = 'import config from ' + JSON.stringify(configUrl) + `; config({ mode: ${JSON.stringify(mode)} });`;
      const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('VITE_')));
      const result = spawnSync(process.execPath, ['--input-type=module', '-e', code], { cwd, env, encoding: 'utf8' });
      assert.notEqual(result.status, 0, name);
      assert.match(result.stderr, /VITE_CUSTOM_CONFIG/);
      assert.equal(result.stderr.includes(secret), false);
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  }
});
