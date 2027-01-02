import assert from 'node:assert/strict';
import { test } from 'node:test';
import { billingMode, isBillingTestEnabled } from '../server/billing-activation.mjs';
import billingHandler from '../api/billing.js';

const STAGING_REF = 'abcdefghijklmnopqrst';
const enabledSettings = Object.freeze({
  VITE_SUPABASE_URL: `https://${STAGING_REF}.supabase.co`,
  SUPABASE_PUBLISHABLE_KEY: 'test-public',
  SUPABASE_SECRET_KEY: 'test-server',
  EYLO_ENVIRONMENT: 'staging',
  EYLO_BILLING_TEST_ENABLED: '1',
  EYLO_STAGING_SUPABASE_REF: STAGING_REF,
  EYLO_STAGING_CONFIRMED_REF: STAGING_REF,
  STRIPE_SECRET_KEY: 'sk_test_fixture',
  STRIPE_WEBHOOK_SECRET: 'whsec_fixture',
  STRIPE_PRO_PRICE_ID: 'price_fixturepro',
  STRIPE_FOUNDER_PRICE_ID: 'price_fixturefounder',
});

test('billing test-mode activation requires every explicit staging identity and secret', () => {
  assert.equal(isBillingTestEnabled(enabledSettings), true);
  assert.equal(isBillingTestEnabled({ ...enabledSettings, VERCEL_ENV: 'production' }), false);
  for (const key of Object.keys(enabledSettings)) {
    const missing = { ...enabledSettings };
    delete missing[key];
    assert.equal(isBillingTestEnabled(missing), false, `missing ${key} must fail closed`);
  }
});

test('checkout is never activated on live EYLO, unrelated tenant or with live Stripe keys', () => {
  const productionRef = 'kbzjngpzxpniaumlupaa';
  const unrelatedRef = 'umzrggayitzfgrrofjnw';
  for (const ref of [productionRef, unrelatedRef, 'eqgukmgmmbpxjstleipe']) {
    assert.equal(isBillingTestEnabled({
      ...enabledSettings,
      VITE_SUPABASE_URL: `https://${ref}.supabase.co`,
      EYLO_STAGING_SUPABASE_REF: ref,
      EYLO_STAGING_CONFIRMED_REF: ref,
    }), false);
  }
  assert.equal(isBillingTestEnabled({ ...enabledSettings, EYLO_ENVIRONMENT: 'production' }), false);
  assert.equal(isBillingTestEnabled({ ...enabledSettings, STRIPE_SECRET_KEY: 'sk_live_forbidden' }), false);
  assert.equal(isBillingTestEnabled({ ...enabledSettings, EYLO_STAGING_CONFIRMED_REF: 'differentprojectrefx' }), false);
  assert.equal(isBillingTestEnabled({ ...enabledSettings, VITE_SUPABASE_URL: 'https://example.invalid' }), false);
});

function fakeResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(key, value) { this.headers[key] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
  };
}

test('disabled billing POST is blocked before user or Stripe network requests', async () => {
  const originalFetch = globalThis.fetch;
  const environmentKeys = Object.keys(enabledSettings);
  const previous = Object.fromEntries(environmentKeys.map(key => [key, process.env[key]]));
  try {
    for (const key of environmentKeys) process.env[key] = enabledSettings[key];
    process.env.EYLO_BILLING_TEST_ENABLED = '0';
    globalThis.fetch = () => { throw new Error('No upstream request is allowed while disabled.'); };
    const response = fakeResponse();
    await billingHandler({ method: 'POST', headers: {}, body: { action: 'checkout', plan: 'pro' } }, response);
    assert.equal(response.statusCode, 503);
    assert.equal(response.body.code, 'BILLING_TEST_DISABLED');
    assert.equal(response.headers['Cache-Control'], 'private, no-store');
  } finally {
    globalThis.fetch = originalFetch;
    for (const key of environmentKeys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});

test('billing refuses ambiguous plans, deletion-enabled staging, proxy routing and unknown deployment environments', () => {
  for (const patch of [
    { STRIPE_FOUNDER_PRICE_ID: enabledSettings.STRIPE_PRO_PRICE_ID },
    { VITE_SUPABASE_USE_PROXY: 'true' },
    { EYLO_PRIVACY_DELETION_ENABLED: 'true' },
    { VERCEL_ENV: 'unknown' },
  ]) assert.equal(isBillingTestEnabled({ ...enabledSettings, ...patch }), false);
  assert.equal(isBillingTestEnabled({ ...enabledSettings, VERCEL_ENV: 'development' }), true);
  assert.equal(isBillingTestEnabled({ ...enabledSettings, VERCEL_ENV: 'preview', SUPABASE_URL: enabledSettings.VITE_SUPABASE_URL }), true);
});

test('conflicting billing configuration blocks POST before any upstream request', async () => {
  const keys = [...Object.keys(enabledSettings), 'VERCEL_ENV', 'SUPABASE_URL', 'VITE_SUPABASE_USE_PROXY', 'EYLO_PRIVACY_DELETION_ENABLED', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'];
  const previous = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  const originalFetch = globalThis.fetch;
  try {
    for (const key of keys) delete process.env[key];
    Object.assign(process.env, enabledSettings, { STRIPE_FOUNDER_PRICE_ID: enabledSettings.STRIPE_PRO_PRICE_ID });
    let calls = 0;
    globalThis.fetch = () => { calls++; throw new Error('No upstream request permitted.'); };
    const response = fakeResponse();
    await billingHandler({ method: 'POST', headers: {}, body: { action: 'checkout', plan: 'pro' } }, response);
    assert.equal(response.statusCode, 503);
    assert.equal(response.body.code, 'BILLING_TEST_DISABLED');
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = originalFetch;
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});

test('live payments need the owner switch, production identity and live credentials together', () => {
  const live = {
    VERCEL_ENV: 'production', EYLO_BILLING_LIVE_ENABLED: '1', VITE_SUPABASE_URL: 'https://kbzjngpzxpniaumlupaa.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'live-public', SUPABASE_SECRET_KEY: 'live-server',
    STRIPE_SECRET_KEY: 'sk_live_fixture', STRIPE_WEBHOOK_SECRET: 'whsec_fixture', STRIPE_PRO_PRICE_ID: 'price_livepro', STRIPE_FOUNDER_PRICE_ID: 'price_livefounder',
  };
  assert.equal(billingMode(live), 'live');
  assert.equal(isBillingTestEnabled(live), false);
  for (const key of Object.keys(live)) assert.equal(billingMode({ ...live, [key]: undefined }), '', `missing ${key} must keep payments off`);
  for (const patch of [
    { VERCEL_ENV: 'preview' }, { EYLO_ENVIRONMENT: 'staging' }, { STRIPE_SECRET_KEY: 'sk_test_fixture' },
    { VITE_SUPABASE_URL: `https://${STAGING_REF}.supabase.co` }, { STRIPE_FOUNDER_PRICE_ID: 'price_livepro' }, { EYLO_BILLING_TEST_ENABLED: '1' },
  ]) assert.equal(billingMode({ ...live, ...patch }), '', JSON.stringify(patch));
  assert.equal(billingMode(enabledSettings), 'test');
});
