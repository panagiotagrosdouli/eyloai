import test from 'node:test';
import assert from 'node:assert/strict';
import { billingActive, serverHeaders, authenticate } from '../server/eyra-auth-boundary.mjs';

test('secret-key authentication headers never use browser-facing bearer credentials', () => {
  const secret = serverHeaders('sb_secret_fake');
  assert.equal(secret.apikey, 'sb_secret_fake');
  assert.equal(secret.authorization, undefined);
  const legacy = serverHeaders('synthetic-service-key');
  assert.equal(legacy.authorization, 'Bearer synthetic-service-key');
});

test('missing user bearer fails before any network request', async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error('unexpected'); };
  try {
    assert.equal(await authenticate(undefined), null);
    assert.equal(await authenticate('Basic hello'), null);
    assert.equal(calls, 0);
  } finally { globalThis.fetch = original; }
});

test('billing controls do not claim active without every required entitlement secret', () => {
  const keys = ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'STRIPE_PRO_PRICE_ID', 'STRIPE_FOUNDER_PRICE_ID', 'SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY'];
  const saved = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  try {
    for (const key of keys) delete process.env[key];
    assert.equal(billingActive(), false);
  } finally {
    for (const key of keys) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  }
});

const stagingSettings = {
  "VITE_SUPABASE_URL": "https://abcdefghijklmnopqrst.supabase.co",
  "SUPABASE_PUBLISHABLE_KEY": "fixture-public",
  "SUPABASE_SECRET_KEY": "fixture-server",
  "EYLO_ENVIRONMENT": "staging",
  "EYLO_BILLING_TEST_ENABLED": "1",
  "EYLO_STAGING_SUPABASE_REF": "abcdefghijklmnopqrst",
  "EYLO_STAGING_CONFIRMED_REF": "abcdefghijklmnopqrst",
  "STRIPE_SECRET_KEY": "sk_test_fixture",
  "STRIPE_WEBHOOK_SECRET": "whsec_fixture",
  "STRIPE_PRO_PRICE_ID": "price_fixturepro",
  "STRIPE_FOUNDER_PRICE_ID": "price_fixturefounder"
};
const ownerId = '00000000-0000-4000-8000-000000000001';
const otherId = '00000000-0000-4000-8000-000000000002';

async function withStagingAuth(run) {
  const keys = [...Object.keys(stagingSettings), 'VERCEL_ENV', 'SUPABASE_URL',
    'VITE_SUPABASE_USE_PROXY', 'EYLO_PRIVACY_DELETION_ENABLED',
    'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'];
  const previous = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  const originalFetch = globalThis.fetch;
  try {
    for (const key of keys) delete process.env[key];
    Object.assign(process.env, stagingSettings);
    assert.equal(billingActive(), true);
    await run();
  } finally {
    globalThis.fetch = originalFetch;
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
}

test('EYRA accepts only one owner-bound entitlement or an empty result', async () => {
  await withStagingAuth(async () => {
    for (const receipt of [[{ user_id: ownerId, plan: 'pro' }], []]) {
      const calls = [];
      globalThis.fetch = async (url, options) => {
        calls.push(url);
        assert.equal(options.redirect, 'error');
        assert.equal(options.cache, 'no-store');
        if (url.endsWith('/auth/v1/user')) return Response.json({ id: ownerId });
        assert.ok(url.includes('user_id=eq.' + ownerId));
        assert.ok(url.endsWith('&limit=2'));
        return Response.json(receipt);
      };
      const identity = await authenticate('Bearer fixture-user');
      assert.deepEqual(identity.entitlement, receipt[0] || {});
      assert.equal(calls.length, 2);
    }
  });
});

test('EYRA fails closed on malformed, mismatched and ambiguous entitlement receipts', async () => {
  await withStagingAuth(async () => {
    for (const receipt of [[{ user_id: otherId, plan: 'pro' }], [{ plan: 'pro' }],
      [null], [{ user_id: ownerId }, { user_id: ownerId }], { user_id: ownerId }]) {
      globalThis.fetch = async url => url.endsWith('/auth/v1/user')
        ? Response.json({ id: ownerId }) : Response.json(receipt);
      await assert.rejects(authenticate('Bearer fixture-user'), /ownership could not be verified/);
    }
  });
});

test('EYRA credential-bearing fetches refuse redirects and do not continue after a failed Auth request', async () => {
  await withStagingAuth(async () => {
    for (const failAt of ['auth', 'entitlement']) {
      let calls = 0;
      globalThis.fetch = async (url, options) => {
        calls += 1;
        assert.equal(options.redirect, 'error');
        if (url.endsWith('/auth/v1/user') && failAt === 'entitlement') return Response.json({ id: ownerId });
        throw new TypeError('synthetic redirect refused');
      };
      await assert.rejects(authenticate('Bearer fixture-user'), /synthetic redirect refused/);
      assert.equal(calls, failAt === 'auth' ? 1 : 2);
    }
    let calls = 0;
    globalThis.fetch = async () => {
      calls += 1;
      return new Response(null, { status: 401 });
    };
    assert.equal(await authenticate('Bearer fixture-user'), null);
    assert.equal(calls, 1);
  });
});

test('EYRA does not query entitlements when billing activation is disabled', async () => {
  await withStagingAuth(async () => {
    process.env.EYLO_BILLING_TEST_ENABLED = '0';
    let calls = 0;
    globalThis.fetch = async url => {
      calls += 1;
      assert.ok(url.endsWith('/auth/v1/user'));
      return Response.json({ id: ownerId });
    };
    assert.deepEqual((await authenticate('Bearer fixture-user')).entitlement, {});
    assert.equal(calls, 1);
  });
});
