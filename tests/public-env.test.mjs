import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { unsafePublicEnvironmentVariables } from '../server/public-env.mjs';

test('public environment accepts publishable keys and reports no credential values', () => {
  const result = unsafePublicEnvironmentVariables({
    VITE_SUPABASE_URL: 'https://example.supabase.co',
    VITE_SUPABASE_ANON_KEY: 'sb_publishable_fixture',
    SUPABASE_SECRET_KEY: 'server-only-fixture',
  });
  assert.deepEqual(result, []);
  assert.ok(!JSON.stringify(result).includes('server-only-fixture'));
});

test('public environment blocks secret-key prefixes and credential-bearing variable names', () => {
  const result = unsafePublicEnvironmentVariables({
    VITE_SUPABASE_ANON_KEY: 'sb_secret_fixture',
    VITE_OPENAI_API_KEY: 'private-fixture',
    SUPABASE_SECRET_KEY: 'server-only-fixture',
  });
  assert.deepEqual(result, ['VITE_OPENAI_API_KEY', 'VITE_SUPABASE_ANON_KEY']);
  assert.ok(!JSON.stringify(result).includes('fixture'));
});

test('public environment blocks legacy service-role JWTs', () => {
  const jwt = 'header.' + Buffer.from(JSON.stringify({ role: 'service_role' })).toString('base64url') + '.signature';
  assert.deepEqual(
    unsafePublicEnvironmentVariables({ VITE_SUPABASE_ANON_KEY: jwt }),
    ['VITE_SUPABASE_ANON_KEY'],
  );
});

test('Vite refuses to start when a private Supabase key is configured for the browser', () => {
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (key.startsWith('VITE_')) delete env[key];
  }
  env.VITE_SUPABASE_ANON_KEY = 'sb_secret_fixture_value';

  const result = spawnSync(process.execPath, [
    '--input-type=module',
    '-e',
    "import config from './vite.config.js'; config({ mode: 'production' });",
  ], { cwd: process.cwd(), env, encoding: 'utf8' });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /VITE_SUPABASE_ANON_KEY/);
  assert.ok(!result.stderr.includes('sb_secret_fixture_value'));
});
