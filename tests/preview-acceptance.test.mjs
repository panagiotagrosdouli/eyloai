import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { requirePreview } from '../scripts/preview-preflight.mjs';
import { approvedConcurrencyOrigin, finishConcurrencyTest } from '../scripts/staging-concurrency-guard.mjs';
import { validateMeetingsStagingTarget } from '../src/lib/meetings-e2e-target.mjs';
import { inspectVercelSupabaseEnvironment } from '../server/vercel-supabase-environment.mjs';

const sha = 'a'.repeat(40);
const target = new URL('https://preview.example.org');
const environment = {
  EYLO_ENVIRONMENT: 'staging', EYLO_STAGING_SUPABASE_REF: 'a'.repeat(20),
  EYLO_STAGING_CONFIRMED_REF: 'a'.repeat(20), EYLO_STAGING_ALLOW_EPHEMERAL_WRITES: 'YES',
  EYLO_STAGING_SUPABASE_URL: 'https://' + 'a'.repeat(20) + '.supabase.co',
  EYLO_STAGING_SUPABASE_ANON_KEY: 'sb_publishable_fixture',
  EYLO_STAGING_TEST_OWNER_EMAIL: 'owner@example.test', EYLO_STAGING_TEST_OWNER_PASSWORD: 'fixture',
  EYLO_STAGING_TEST_OUTSIDER_EMAIL: 'reader@example.test', EYLO_STAGING_TEST_OUTSIDER_PASSWORD: 'fixture',
};

test('preview proof binds the server and bundle before and after capability inspection', async () => {
  const identity = { deployment_sha: sha, environment: 'preview', provenance_verified: true };
  const expected = [{ git_commit: sha }, identity, { ai: false, contact: false, billing: false }, { git_commit: sha }, identity];
  const run = async (index, replacement) => {
    let calls = 0;
    await requirePreview(target, sha, async (url, init) => {
      assert.equal(init.redirect, 'error');
      assert.equal(url.origin, target.origin);
      const n = calls++;
      return Response.json(n === index ? replacement : expected[n]);
    });
    assert.equal(calls, 5);
  };
  await run(-1);
  for (const [i, payload] of [[0, {}], [1, { ...identity, environment: 'production' }], [2, { billing: 'false' }],
    [3, { git_commit: 'b'.repeat(40) }], [4, { ...identity, provenance_verified: false }]]) {
    await assert.rejects(run(i, payload), /Refusing/);
  }
  await assert.rejects(requirePreview(target, 'short'), /Exact/);
  await assert.rejects(requirePreview(target, sha, async () => { throw Error('private-marker'); }),
    error => !String(error).includes('private-marker') && /Refusing/.test(error.message));
});

test('all hosted UI suites verify provenance before launching a credentialed browser', () => {
  for (const suite of ['learn', 'time-tracker', 'native-meetings', 'quiz-generator', 'eylo-2030']) {
    const source = readFileSync(new URL('./e2e-' + suite + '.mjs', import.meta.url), 'utf8');
    assert.match(source, /const target = validateMeetingsStagingTarget\([\s\S]*await requirePreview\(target\);[\s\S]*chromium.launch/);
  }
  for (const host of ['eyloai.vercel.app.', 'localhost.', 'test.localhost', 'intranet', 'db.internal']) {
    assert.throws(() => validateMeetingsStagingTarget('https://' + host, host));
  }
});

test('preview refuses proxy routing and arbitrary browser key strings', () => {
  const env = { ...environment, VERCEL_ENV: 'preview', SUPABASE_SECRET_KEY: 'fixture',
    SUPABASE_URL: environment.EYLO_STAGING_SUPABASE_URL, VITE_SUPABASE_URL: environment.EYLO_STAGING_SUPABASE_URL,
    VITE_SUPABASE_ANON_KEY: environment.EYLO_STAGING_SUPABASE_ANON_KEY };
  assert.ok(inspectVercelSupabaseEnvironment(env).safe);
  assert.equal(inspectVercelSupabaseEnvironment({ ...env, VITE_SUPABASE_USE_PROXY: 'true' }).safe, false);
  assert.equal(inspectVercelSupabaseEnvironment({ ...env, VITE_SUPABASE_ANON_KEY: 'arbitrary' }).safe, false);
});

test('concurrency requires independent approval and distinct accounts with a public key', () => {
  assert.equal(approvedConcurrencyOrigin(environment), environment.EYLO_STAGING_SUPABASE_URL);
  for (const patch of [{ EYLO_STAGING_CONFIRMED_REF: '' }, { EYLO_STAGING_ALLOW_EPHEMERAL_WRITES: '' },
    { EYLO_STAGING_TEST_OUTSIDER_EMAIL: ' OWNER@example.test ' }, { VERCEL_ENV: 'production' },
    { EYLO_STAGING_SUPABASE_ANON_KEY: 'private-marker' }]) {
    assert.throws(() => approvedConcurrencyOrigin({ ...environment, ...patch }), /Concurrency acceptance/);
  }
});

test('cleanup fails the suite after trying every local session even if deletion fails', async () => {
  let count = 0;
  const client = { auth: { signOut: async ({ scope }) => {
    assert.equal(scope, 'local');
    count++;
    return { error: null };
  } } };
  await assert.rejects(finishConcurrencyTest([client, client], async () => { throw Error('private-marker'); }), /cleanup incomplete/);
  assert.equal(count, 2);
  await assert.rejects(finishConcurrencyTest([{ auth: { signOut: async () => ({ error: {} }) } }], async () => {}), /cleanup incomplete/);
  await finishConcurrencyTest([client], async () => {});
  assert.equal(count, 3);
});
