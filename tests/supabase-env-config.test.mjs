import test from 'node:test';
import assert from 'node:assert/strict';
import { validateEnvironment } from '../src/lib/config/env.js';

test('missing Supabase values fail closed without project fallbacks', () => {
  const result = validateEnvironment({});

  assert.equal(result.ok, false);
  assert.deepEqual(result.missing, [
    'VITE_SUPABASE_URL',
    'VITE_SUPABASE_ANON_KEY',
  ]);
  assert.deepEqual(result.values, {
    VITE_SUPABASE_URL: '',
    VITE_SUPABASE_ANON_KEY: '',
  });
});

test('explicit valid Supabase configuration is accepted', () => {
  const result = validateEnvironment({
    VITE_SUPABASE_URL: 'https://example.supabase.co',
    VITE_SUPABASE_ANON_KEY: 'sb_publishable_test',
  });

  assert.equal(result.ok, true);
  assert.deepEqual(result.missing, []);
  assert.deepEqual(result.invalid, []);
});

test('modern publishable browser key is accepted as the legacy anon-key alias', () => {
  const result = validateEnvironment({
    VITE_SUPABASE_URL: 'https://example.supabase.co',
    VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
  });

  assert.equal(result.ok, true);
  assert.deepEqual(result.values, {
    VITE_SUPABASE_URL: 'https://example.supabase.co',
    VITE_SUPABASE_ANON_KEY: 'sb_publishable_test',
  });
});

test('invalid Supabase URLs are rejected', () => {
  const result = validateEnvironment({
    VITE_SUPABASE_URL: 'https://example.com',
    VITE_SUPABASE_ANON_KEY: 'sb_publishable_test',
  });

  assert.equal(result.ok, false);
  assert.deepEqual(result.invalid, ['VITE_SUPABASE_URL']);
});

test('canonical production origins are pinned to the verified EYLO Supabase project', () => {
  const expected = 'https://kbzjngpzxpniaumlupaa.supabase.co';
  assert.equal(validateEnvironment({ PROD: true, VITE_SUPABASE_URL: expected, VITE_SUPABASE_ANON_KEY: 'test' }, 'eyloai.vercel.app').ok, true);
  for (const host of ['eyloai.vercel.app', 'panagiotagrosdouli.github.io']) {
    assert.deepEqual(validateEnvironment({ PROD: true, VITE_SUPABASE_URL: 'https://other-tenant.supabase.co', VITE_SUPABASE_ANON_KEY: 'test' }, host).invalid, ['VITE_SUPABASE_URL']);
  }
  assert.equal(validateEnvironment({ PROD: true, VITE_SUPABASE_URL: 'https://preview-tenant.supabase.co', VITE_SUPABASE_ANON_KEY: 'test' }, 'eyloai-git-preview.vercel.app').ok, true);
});

test('Preview browser configuration must match its explicitly designated staging ref', () => {
  const ref = 'abcdefghijklmnopqrst';
  const good = {
    VERCEL_ENV: 'preview',
    VITE_STAGING_SUPABASE_REF: ref,
    VITE_SUPABASE_URL: `https://${ref}.supabase.co`,
    VITE_SUPABASE_ANON_KEY: 'sb_publishable_preview',
  };
  assert.equal(validateEnvironment(good).ok, true);
  assert.deepEqual(validateEnvironment({ ...good, VITE_SUPABASE_URL: 'https://kbzjngpzxpniaumlupaa.supabase.co' }).invalid, ['VITE_SUPABASE_URL']);
  assert.deepEqual(validateEnvironment({ ...good, VITE_STAGING_SUPABASE_REF: '' }).invalid, ['VITE_SUPABASE_URL']);
  const unrelated = 'eqgukmgmmbpxjstleipe';
  assert.deepEqual(validateEnvironment({
    ...good,
    VITE_STAGING_SUPABASE_REF: unrelated,
    VITE_SUPABASE_URL: `https://${unrelated}.supabase.co`,
  }).invalid, ['VITE_SUPABASE_URL']);
});

test('Vercel production builds are pinned to the production tenant', () => {
  const good = {
    VERCEL_ENV: 'production',
    VITE_SUPABASE_URL: 'https://kbzjngpzxpniaumlupaa.supabase.co',
    VITE_SUPABASE_ANON_KEY: 'sb_publishable_production',
  };
  assert.equal(validateEnvironment(good).ok, true);
  assert.deepEqual(validateEnvironment({ ...good, VITE_SUPABASE_URL: 'https://abcdefghijklmnopqrst.supabase.co' }).invalid, ['VITE_SUPABASE_URL']);
});

test('frontend Supabase URLs reject credentials, ports, paths, queries and fragments', () => {
  for (const url of [
    'https://user:pass@example.supabase.co',
    'https://example.supabase.co:444',
    'https://example.supabase.co/project',
    'https://example.supabase.co/?token=private',
    'https://example.supabase.co/#fragment',
  ]) {
    assert.deepEqual(validateEnvironment({ VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: 'test' }).invalid, ['VITE_SUPABASE_URL']);
  }
});
