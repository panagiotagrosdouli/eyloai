import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { inspectVercelSupabaseEnvironment } from '../server/vercel-supabase-environment.mjs';

const ref = 'abcdefghijklmnopqrst';
const stageUrl = `https://${ref}.supabase.co`;
const preview = {
  VERCEL_ENV: 'preview',
  EYLO_ENVIRONMENT: 'staging',
  EYLO_STAGING_SUPABASE_REF: ref,
  EYLO_STAGING_CONFIRMED_REF: ref,
  VITE_SUPABASE_URL: stageUrl,
  VITE_SUPABASE_ANON_KEY: 'sb_publishable_preview',
  SUPABASE_URL: stageUrl,
  SUPABASE_SECRET_KEY: 'sb_secret_preview',
};

test('Preview builds require confirmed, matching browser and server staging identities', () => {
  assert.deepEqual(inspectVercelSupabaseEnvironment(preview), {
    safe: true,
    target: 'preview',
    reason: 'SUPABASE_DEPLOYMENT_IDENTITY_VERIFIED',
    missing: [],
    invalid: [],
  });
  for (const env of [
    { ...preview, EYLO_ENVIRONMENT: 'production' },
    { ...preview, EYLO_STAGING_CONFIRMED_REF: 'zyxwvutsrqponmlkjihg' },
    { ...preview, SUPABASE_URL: 'https://kbzjngpzxpniaumlupaa.supabase.co' },
    { ...preview, VITE_SUPABASE_URL: 'https://kbzjngpzxpniaumlupaa.supabase.co' },
    { ...preview, SUPABASE_URL: undefined },
    { ...preview, EYLO_STAGING_SUPABASE_REF: 'eqgukmgmmbpxjstleipe', EYLO_STAGING_CONFIRMED_REF: 'eqgukmgmmbpxjstleipe', VITE_SUPABASE_URL: 'https://eqgukmgmmbpxjstleipe.supabase.co', SUPABASE_URL: 'https://eqgukmgmmbpxjstleipe.supabase.co' },
  ]) {
    assert.equal(inspectVercelSupabaseEnvironment(env).safe, false);
  }
});

test('Preview builds fail closed when Vercel variables are absent despite .env.production', () => {
  const result = inspectVercelSupabaseEnvironment({ VERCEL_ENV: 'preview' });
  assert.equal(result.safe, false);
  assert.equal(result.target, 'preview');
  assert.ok(result.missing.includes('VITE_SUPABASE_URL'));
  assert.ok(result.invalid.includes('EYLO_STAGING_SUPABASE_REF'));
  assert.ok(result.missing.includes('SUPABASE_SECRET_KEY or SUPABASE_SERVICE_ROLE_KEY'));
});

test('production builds accept only the verified production identity', () => {
  const production = {
    VERCEL_ENV: 'production',
    VITE_SUPABASE_URL: 'https://kbzjngpzxpniaumlupaa.supabase.co',
    VITE_SUPABASE_ANON_KEY: 'sb_publishable_production',
    SUPABASE_URL: 'https://kbzjngpzxpniaumlupaa.supabase.co',
    SUPABASE_SECRET_KEY: 'sb_secret_production',
  };
  assert.equal(inspectVercelSupabaseEnvironment(production).safe, true);
  assert.equal(inspectVercelSupabaseEnvironment({ ...production, SUPABASE_URL: stageUrl }).safe, false);
});

test('modern publishable browser key is accepted for hosted identity checks', () => {
  const { VITE_SUPABASE_ANON_KEY, ...withoutLegacyName } = preview;
  assert.equal(inspectVercelSupabaseEnvironment({
    ...withoutLegacyName,
    VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_preview',
  }).safe, true);
});

test('a service-role JWT cannot pass as a browser publishable key', () => {
  const payload = Buffer.from(JSON.stringify({ role: 'service_role' })).toString('base64url');
  const serviceJwt = `header.${payload}.signature`;
  assert.deepEqual(privateKeyResult(serviceJwt), ['VITE_SUPABASE_ANON_KEY or VITE_SUPABASE_PUBLISHABLE_KEY']);
});

test('local builds do not need or disclose hosted credentials', () => {
  assert.equal(inspectVercelSupabaseEnvironment({}).safe, true);
});

test('Vercel ignored-build guard skips only unsafe Previews and lets verified targets continue', () => {
  const script = fileURLToPath(new URL('../scripts/check-vercel-supabase-environment.mjs', import.meta.url));
  const skipped = spawnSync(process.execPath, [script, '--vercel-ignore'], {
    encoding: 'utf8', env: { ...process.env, VERCEL_ENV: 'preview' },
  });
  assert.equal(skipped.status, 0);
  assert.match(skipped.stderr, /PREVIEW_BUILD_SKIPPED/);
  assert.doesNotMatch(skipped.stderr, /kbzjngpzxpniaumlupaa|sb_secret_preview/i);

  const continued = spawnSync(process.execPath, [script, '--vercel-ignore'], {
    encoding: 'utf8', env: { ...process.env, ...preview },
  });
  assert.equal(continued.status, 1);
  assert.equal(continued.stderr, '');
});

function privateKeyResult(key) {
  return inspectVercelSupabaseEnvironment({
    ...preview,
    VITE_SUPABASE_ANON_KEY: key,
  }).invalid;
}
