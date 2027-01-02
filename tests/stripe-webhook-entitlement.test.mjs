import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import handler from '../api/stripe-webhook.js';
import { isBillingTestEnabled } from '../server/billing-activation.mjs';

const USER = '11111111-1111-4111-8111-111111111111';
const env = {
  EYLO_ENVIRONMENT: 'staging', EYLO_BILLING_TEST_ENABLED: '1', EYLO_STAGING_SUPABASE_REF: 'fixtureprojectrefabc', EYLO_STAGING_CONFIRMED_REF: 'fixtureprojectrefabc',
  STRIPE_SECRET_KEY: 'sk_test_fixture', STRIPE_WEBHOOK_SECRET: 'whsec_fixture',
  STRIPE_PRO_PRICE_ID: 'price_pro', STRIPE_FOUNDER_PRICE_ID: 'price_founder',
  SUPABASE_URL: 'https://fixtureprojectrefabc.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_fixture',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fixture',
};

async function deliver(subscription, { extra = {}, livemode = false, code = 200 } = {}) {
  const previous = { ...process.env };
  const realFetch = globalThis.fetch;
  const settings = { ...env, ...extra };
  Object.assign(process.env, settings);
  const calls = [];
  globalThis.fetch = async (url, options) => { calls.push(JSON.parse(options.body)); return new Response('{}'); };
  try {
    if (!Object.keys(extra).length) assert.equal(isBillingTestEnabled(), true, 'fixture must enable staging test billing');
    const payload = JSON.stringify({ id: 'evt_1', type: 'customer.subscription.updated', created: 1, livemode,
      data: { object: { id: 'sub_1', customer: 'cus_1', status: 'active', ...subscription } } });
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = crypto.createHmac('sha256', env.STRIPE_WEBHOOK_SECRET).update(`${timestamp}.${payload}`).digest('hex');
    const request = Object.assign(Readable.from([Buffer.from(payload)]),
      { method: 'POST', headers: { 'stripe-signature': `t=${timestamp},v1=${signature}` } });
    const response = { status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
    await handler(request, response);
    assert.equal(response.code, code, JSON.stringify(response.body));
    return calls[0];
  } finally {
    globalThis.fetch = realFetch;
    for (const key of Object.keys(settings)) {
      if (previous[key] === undefined) delete process.env[key]; else process.env[key] = previous[key];
    }
  }
}

const item = (id, end = 1800000000) => ({ items: { data: [{ price: { id }, current_period_end: end }] } });

test('renewal date is read from subscription items', async () => {
  const saved = await deliver({ metadata: { user_id: USER, plan: 'pro' }, ...item('price_pro') });
  assert.equal(saved.p_subscription_renewal_at, new Date(1800000000 * 1000).toISOString());
});

test('a portal plan change overrides stale Checkout metadata', async () => {
  const saved = await deliver({ metadata: { user_id: USER, plan: 'founder' }, ...item('price_pro') });
  assert.equal(saved.p_plan, 'pro');
});

test('an unrecognized price grants no paid plan', async () => {
  const saved = await deliver({ metadata: { user_id: USER, plan: 'founder' }, ...item('price_other') });
  assert.equal(saved.p_plan, 'free');
});

test('live billing accepts signed live events and refuses test events', async () => {
  const extra = { VERCEL_ENV: 'production', EYLO_ENVIRONMENT: 'production', EYLO_BILLING_TEST_ENABLED: '0', EYLO_BILLING_LIVE_ENABLED: '1',
    STRIPE_SECRET_KEY: 'sk_live_fixture', SUPABASE_URL: 'https://kbzjngpzxpniaumlupaa.supabase.co' };
  const subscription = { metadata: { user_id: USER }, ...item('price_pro') };
  assert.equal((await deliver(subscription, { extra, livemode: true })).p_plan, 'pro');
  assert.equal(await deliver(subscription, { extra, livemode: false, code: 400 }), undefined);
  assert.equal(await deliver(subscription, { livemode: true, code: 400 }), undefined);
});
