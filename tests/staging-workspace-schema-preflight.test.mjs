import test from 'node:test';
import assert from 'node:assert/strict';
import { assertStagingSchemaConfig, verifyStagingWorkspaceSchema, WORKSPACE_SCHEMA_CONTRACTS } from '../scripts/verify-workspace-schema-staging.mjs';

// Unsigned synthetic JWT-shaped fixtures for local configuration checks only.
// Actual PostgREST is responsible for cryptographic validation.
const jwt = (claims, alg = 'HS256') => [
  Buffer.from(JSON.stringify({ alg })).toString('base64url'),
  Buffer.from(JSON.stringify(claims)).toString('base64url'),
  'fixture-signature',
].join('.');
const userClaims = {
  role: 'authenticated', aud: 'authenticated', sub: '00000000-0000-4000-8000-000000000001',
  iss: 'https://abcdefghijklmnopqrst.supabase.co/auth/v1', exp: Math.floor(Date.now() / 1000) + 3600,
};
const valid = {
  EYLO_ENVIRONMENT: 'staging',
  EYLO_STAGING_SUPABASE_REF: 'abcdefghijklmnopqrst',
  EYLO_STAGING_CONFIRMED_REF: 'abcdefghijklmnopqrst',
  VITE_SUPABASE_URL: 'https://abcdefghijklmnopqrst.supabase.co',
  VITE_SUPABASE_ANON_KEY: 'sb_publishable_fixture',
  EYLO_STAGING_TEST_JWT: jwt(userClaims),
};

test('schema preflight rejects production, unrelated, unconfirmed and mismatched staging projects', () => {
  for (const patch of [
    { EYLO_ENVIRONMENT: 'production' },
    { EYLO_STAGING_SUPABASE_REF: 'kbzjngpzxpniaumlupaa', EYLO_STAGING_CONFIRMED_REF: 'kbzjngpzxpniaumlupaa', VITE_SUPABASE_URL: 'https://kbzjngpzxpniaumlupaa.supabase.co' },
    { EYLO_STAGING_SUPABASE_REF: 'umzrggayitzfgrrofjnw', EYLO_STAGING_CONFIRMED_REF: 'umzrggayitzfgrrofjnw', VITE_SUPABASE_URL: 'https://umzrggayitzfgrrofjnw.supabase.co' },
    { EYLO_STAGING_CONFIRMED_REF: 'aaaaaaaaaaaaaaaaaaaa' },
    { VITE_SUPABASE_URL: 'https://wrong.supabase.co' },
    { EYLO_STAGING_TEST_JWT: '' },
  ]) assert.throws(() => assertStagingSchemaConfig({ ...valid, ...patch }), /staging Supabase/);
});

test('schema preflight verifies actual table and column selections using HEAD only', async () => {
  const seen = [];
  const fetchImpl = async (url, options) => {
    seen.push({ url, options });
    return { ok: true, status: 200 };
  };
  const result = await verifyStagingWorkspaceSchema(valid, fetchImpl);
  assert.equal(result.decision, 'PASS');
  assert.equal(result.checked, WORKSPACE_SCHEMA_CONTRACTS.length);
  assert.ok(seen.every(({ options }) => options.method === 'HEAD' && options.redirect === 'error' && options.cache === 'no-store'));
  assert.equal(result.rls_acceptance_proven, false);
  assert.ok(seen.some(({ url }) => url.includes('/rest/v1/projects?select=id%2Cuser_id%2Ccreated_date%2Cupdated_date')));
  assert.ok(seen.some(({ url }) => url.includes('/rest/v1/eylo_files?select=id%2Cuser_id%2Cproject_id%2Cupdated_at')));
  assert.doesNotMatch(JSON.stringify(result), /fixture-signature|sb_publishable_fixture|supabase\.co/);
});

test('a missing table or column blocks staging acceptance and never claims success', async () => {
  const result = await verifyStagingWorkspaceSchema(valid, async url => ({
    ok: !url.includes('/eylo_files?'),
    status: url.includes('/eylo_files?') ? 404 : 200,
  }));
  assert.equal(result.decision, 'FAIL');
  assert.deepEqual(result.results.find(row => row.table === 'eylo_files'), {
    table: 'eylo_files',
    status: 'schema_or_visibility_failure',
    http_status: 404,
  });
});

test('network errors are reported per table without leaking secrets or failing open', async () => {
  const result = await verifyStagingWorkspaceSchema(valid, async () => { throw new Error('secret stuff'); });
  assert.equal(result.decision, 'FAIL');
  assert.equal(result.results.length, WORKSPACE_SCHEMA_CONTRACTS.length);
  assert.ok(result.results.every(row => row.status === 'connection_failed'));
  assert.doesNotMatch(JSON.stringify(result), /secret stuff/);
});

test('redirected or contradictory HTTP responses never establish schema visibility', async () => {
  for (const response of [{ ok: true, status: 200, redirected: true }, { ok: true, status: 302 }, { ok: true, status: 401 }]) {
    const result = await verifyStagingWorkspaceSchema(valid, async () => response);
    assert.equal(result.decision, 'FAIL');
    assert.ok(result.results.every(row => row.status !== 'verified'));
  }
});

test('shared staging guard rejects production previews, proxy routing and server credentials before fetch', async () => {
  const legacyForbidden = 'eqgukmgmmbpxjstleipe';
  const patches = [
    { VERCEL_ENV: 'production' }, { VITE_SUPABASE_USE_PROXY: 'true' },
    { VITE_SUPABASE_ANON_KEY: 'sb_secret_forbidden' },
    { VITE_SUPABASE_ANON_KEY: jwt({ role: 'service_role', ref: 'abcdefghijklmnopqrst' }) },
    { VITE_SUPABASE_ANON_KEY: jwt({ role: 'anon', ref: 'otherprojectrefxxxxx' }) },
    { EYLO_STAGING_SUPABASE_REF: legacyForbidden, EYLO_STAGING_CONFIRMED_REF: legacyForbidden,
      VITE_SUPABASE_URL: 'https://' + legacyForbidden + '.supabase.co',
      EYLO_STAGING_TEST_JWT: jwt({ ...userClaims, iss: 'https://' + legacyForbidden + '.supabase.co/auth/v1' }) },
    { EYLO_STAGING_TEST_JWT: jwt({ ...userClaims, role: 'service_role' }) },
    { EYLO_STAGING_TEST_JWT: jwt({ ...userClaims, role: 'anon' }) },
    { EYLO_STAGING_TEST_JWT: jwt({ ...userClaims, aud: 'anon' }) },
    { EYLO_STAGING_TEST_JWT: jwt({ ...userClaims, is_anonymous: true }) },
    { EYLO_STAGING_TEST_JWT: jwt({ ...userClaims, iss: 'https://other.supabase.co/auth/v1' }) },
    { EYLO_STAGING_TEST_JWT: jwt({ ...userClaims, exp: 1 }) },
    { EYLO_STAGING_TEST_JWT: jwt({ ...userClaims, sub: 'wrong' }) },
    { EYLO_STAGING_TEST_JWT: jwt(userClaims, 'none') },
  ];
  for (const patch of patches) {
    let calls = 0;
    await assert.rejects(verifyStagingWorkspaceSchema({ ...valid, ...patch }, async () => { calls++; }), /staging Supabase/);
    assert.equal(calls, 0);
  }
  assert.doesNotThrow(() => assertStagingSchemaConfig({ ...valid, VITE_SUPABASE_ANON_KEY: jwt({ role: 'anon', ref: 'abcdefghijklmnopqrst' }) }));
  assert.doesNotThrow(() => assertStagingSchemaConfig({ ...valid, VITE_SUPABASE_ANON_KEY: '', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fixture' }));
});
