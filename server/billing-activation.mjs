import { readSupabaseApiConfig } from './supabase-config.mjs';

// Activation is deliberately narrower than "credentials are present":
// only an independently provisioned, explicitly identified staging project
// may create Stripe TEST-mode checkout sessions. This does not attest that
// Stripe, database migrations or end-to-end billing were tested.
const REF_FROM_URL = /^https:\/\/([a-z]{20})\.supabase\.co$/;
const EXCLUDED_REFS = new Set([
  'kbzjngpzxpniaumlupaa', // EYLO production
  'umzrggayitzfgrrofjnw', // unrelated historical workspace
  'eqgukmgmmbpxjstleipe', // inactive unrelated job project
]);

const PRODUCTION_REF = 'kbzjngpzxpniaumlupaa';

export function isBillingTestEnabled(env = process.env) {
  const config = readSupabaseApiConfig(env);
  const projectRef = REF_FROM_URL.exec(config.url)?.[1];
  return Boolean(
    projectRef
    && (env.VERCEL_ENV === undefined || env.VERCEL_ENV === 'development' || env.VERCEL_ENV === 'preview')
    && env.VITE_SUPABASE_USE_PROXY !== 'true'
    && env.EYLO_PRIVACY_DELETION_ENABLED !== 'true'
    && !EXCLUDED_REFS.has(projectRef)
    && env.EYLO_ENVIRONMENT === 'staging'
    && env.EYLO_BILLING_TEST_ENABLED === '1'
    && env.EYLO_STAGING_SUPABASE_REF === projectRef
    && env.EYLO_STAGING_CONFIRMED_REF === projectRef
    && config.hasPublicConfig
    && config.hasServerConfig
    && /^sk_test_[A-Za-z0-9_-]+$/.test(env.STRIPE_SECRET_KEY || '')
    && /^whsec_[A-Za-z0-9_-]+$/.test(env.STRIPE_WEBHOOK_SECRET || '')
    && /^price_[A-Za-z0-9_-]+$/.test(env.STRIPE_PRO_PRICE_ID || '')
    && /^price_[A-Za-z0-9_-]+$/.test(env.STRIPE_FOUNDER_PRICE_ID || '')
    && env.STRIPE_PRO_PRICE_ID !== env.STRIPE_FOUNDER_PRICE_ID
  );
}

// Real payments. Credentials alone never switch this on: the owner sets
// EYLO_BILLING_LIVE_ENABLED=1 on the production deployment, which must use the
// production database, a live Stripe key, a signed webhook and two live prices.
export function isBillingLiveEnabled(env = process.env) {
  const config = readSupabaseApiConfig(env);
  return Boolean(
    env.EYLO_BILLING_LIVE_ENABLED === '1'
    && env.VERCEL_ENV === 'production'
    && env.EYLO_ENVIRONMENT !== 'staging'
    && env.EYLO_BILLING_TEST_ENABLED !== '1'
    && REF_FROM_URL.exec(config.url)?.[1] === PRODUCTION_REF
    && config.hasPublicConfig
    && config.hasServerConfig
    && /^(?:sk|rk)_live_[A-Za-z0-9_-]+$/.test(env.STRIPE_SECRET_KEY || '')
    && /^whsec_[A-Za-z0-9_-]+$/.test(env.STRIPE_WEBHOOK_SECRET || '')
    && /^price_[A-Za-z0-9_-]+$/.test(env.STRIPE_PRO_PRICE_ID || '')
    && /^price_[A-Za-z0-9_-]+$/.test(env.STRIPE_FOUNDER_PRICE_ID || '')
    && env.STRIPE_PRO_PRICE_ID !== env.STRIPE_FOUNDER_PRICE_ID
  );
}

/** 'live', 'test', or '' when payments are off. */
export function billingMode(env = process.env) {
  return isBillingLiveEnabled(env) ? 'live' : isBillingTestEnabled(env) ? 'test' : '';
}
