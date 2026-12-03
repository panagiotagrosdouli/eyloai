import test from 'node:test';
import assert from 'node:assert/strict';
import { readSupabaseApiConfig } from '../server/supabase-config.mjs';

test('serverless Supabase configuration fails closed when project URL is missing', () => {
  const config = readSupabaseApiConfig({
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
    SUPABASE_SECRET_KEY: 'sb_secret_test',
  });

  assert.equal(config.url, '');
  assert.equal(config.hasPublicConfig, false);
  assert.equal(config.hasServerConfig, false);
});

test('serverless Supabase configuration rejects non-Supabase and unsafe URLs', () => {
  for (const url of [
    'https://example.com',
    'http://tenant.supabase.co',
    'https://user:pass@tenant.supabase.co',
    'https://tenant.supabase.co:8443',
    'https://tenant.supabase.co/other-project',
  ]) {
    const config = readSupabaseApiConfig({
      VITE_SUPABASE_URL: url,
      VITE_SUPABASE_ANON_KEY: 'sb_publishable_test',
      SUPABASE_SECRET_KEY: 'sb_secret_test',
    });
    assert.equal(config.hasPublicConfig, false, url);
    assert.equal(config.hasServerConfig, false, url);
  }
});

test('serverless Supabase configuration accepts an explicit project and separates public/server keys', () => {
  const config = readSupabaseApiConfig({
    VITE_SUPABASE_URL: 'https://eylo-test.supabase.co/',
    VITE_SUPABASE_ANON_KEY: 'sb_publishable_test',
    SUPABASE_SECRET_KEY: 'sb_secret_test',
  });

  assert.equal(config.url, 'https://eylo-test.supabase.co');
  assert.equal(config.publicKey, 'sb_publishable_test');
  assert.equal(config.serverKey, 'sb_secret_test');
  assert.equal(config.hasPublicConfig, true);
  assert.equal(config.hasServerConfig, true);
});

test('production serverless functions reject any tenant except the verified EYLO project', () => {
  const base = { VERCEL_ENV: 'production', VITE_SUPABASE_ANON_KEY: 'sb_publishable_test', SUPABASE_SECRET_KEY: 'sb_secret_test' };
  assert.equal(readSupabaseApiConfig({ ...base, VITE_SUPABASE_URL: 'https://kbzjngpzxpniaumlupaa.supabase.co' }).hasServerConfig, true);
  const wrong = readSupabaseApiConfig({ ...base, VITE_SUPABASE_URL: 'https://other-tenant.supabase.co' });
  assert.equal(wrong.url, '');
  assert.equal(wrong.hasPublicConfig, false);
  assert.equal(wrong.hasServerConfig, false);
  assert.equal(readSupabaseApiConfig({ ...base, VERCEL_ENV: 'preview', VITE_SUPABASE_URL: 'https://disposable-preview.supabase.co' }).hasServerConfig, false);
});

test('server configuration accepts SUPABASE_URL without requiring a Vite build variable', () => {
  const config = readSupabaseApiConfig({ SUPABASE_URL: 'https://server-only.supabase.co/', SUPABASE_SECRET_KEY: 'fixture-private' });
  assert.equal(config.url, 'https://server-only.supabase.co');
  assert.equal(config.hasServerConfig, true);
});

test('different frontend and server projects fail closed rather than sending credentials to either', () => {
  const config = readSupabaseApiConfig({ SUPABASE_URL: 'https://one.supabase.co', VITE_SUPABASE_URL: 'https://two.supabase.co', SUPABASE_SECRET_KEY: 'fixture-private' });
  assert.equal(config.url, '');
  assert.equal(config.hasServerConfig, false);
});

test('Preview requires a separately designated isolated project and rejects production', () => {
  const base = { VERCEL_ENV: 'preview', EYLO_STAGING_SUPABASE_REF: 'abcdefghijklmnopqrst', SUPABASE_SECRET_KEY: 'fixture-private' };
  const staging = 'https://abcdefghijklmnopqrst.supabase.co';
  for (const url of ['', 'https://kbzjngpzxpniaumlupaa.supabase.co', 'https://other-tenant.supabase.co']) {
    assert.equal(readSupabaseApiConfig({ ...base, SUPABASE_URL: url }).hasServerConfig, false);
  }
  assert.equal(readSupabaseApiConfig({ ...base, SUPABASE_URL: staging }).hasServerConfig, true);
  assert.equal(readSupabaseApiConfig({ ...base, SUPABASE_URL: staging, VITE_SUPABASE_URL: 'https://kbzjngpzxpniaumlupaa.supabase.co' }).hasServerConfig, false);
  assert.equal(readSupabaseApiConfig({ ...base, EYLO_STAGING_SUPABASE_REF: 'kbzjngpzxpniaumlupaa', SUPABASE_URL: 'https://kbzjngpzxpniaumlupaa.supabase.co' }).hasServerConfig, false);
});
