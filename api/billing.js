import { applyCors } from '../src/lib/api-cors.mjs';
import { readSupabaseApiConfig } from '../server/supabase-config.mjs';
import { billingMode } from '../server/billing-activation.mjs';
import crypto from 'node:crypto';
import { MONTHLY_AI_ACTIONS } from '../src/lib/eyra-usage-policy.mjs';
import { subscriptionControls, requireStripeRedirect } from '../src/lib/billing-contract.mjs';

const STRIPE_API_VERSION = '2026-06-24.dahlia';
const CHECKOUT_INTEGRATION_IDENTIFIER = 'eylo_checkout_tkqrmxva';

const USER_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PLANS = {
  free: { rank: 0, monthly_ai_actions: MONTHLY_AI_ACTIONS.free, project_limit: 1 },
  pro: { rank: 1, monthly_ai_actions: MONTHLY_AI_ACTIONS.pro, project_limit: null },
  founder: { rank: 2, monthly_ai_actions: MONTHLY_AI_ACTIONS.founder, project_limit: null },
  institution: { rank: 3, monthly_ai_actions: MONTHLY_AI_ACTIONS.institution, project_limit: null },
};

function supabaseServerKey() {
  return process.env.SUPABASE_SECRET_KEY
    || process.env.SUPABASE_SERVICE_ROLE_KEY;
}

function serverHeaders(key) {
  const headers = { apikey: key, accept: 'application/json' };
  if (!key.startsWith('sb_')) headers.authorization = `Bearer ${key}`;
  return headers;
}

async function identity(authorization) {
  if (typeof authorization !== 'string' || !/^Bearer \S+$/.test(authorization)) return null;

  const config = readSupabaseApiConfig();
  if (!config.hasPublicConfig) return null;
  const { publicKey } = config;

  const userResponse = await fetch(`${config.url}/auth/v1/user`, {
    headers: { authorization, apikey: publicKey },
    cache: 'no-store', signal: AbortSignal.timeout(15000),
  });
  if (!userResponse.ok) return null;
  const user = await userResponse.json();
  if (typeof user?.id !== 'string' || !USER_UUID.test(user.id)) return null;

  let entitlement = {};
  const serverKey = supabaseServerKey();
  if (serverKey) {
    const entitlementResponse = await fetch(
      `${config.url}/rest/v1/billing_entitlements?user_id=eq.${encodeURIComponent(user.id)}&select=*&limit=1`,
      { headers: serverHeaders(serverKey), cache: 'no-store', signal: AbortSignal.timeout(15000) },
    );
    if (!entitlementResponse.ok) {
      throw new Error('Could not load the server-controlled billing entitlement.');
    }
    const rows = await entitlementResponse.json();
    if (!Array.isArray(rows) || rows.length > 1 || (rows.length === 1 && rows[0]?.user_id !== user.id)) {
      throw new Error('Billing entitlement ownership could not be verified.');
    }
    entitlement = rows[0] || {};
  }

  return { user, entitlement };
}

function stripeConfigured() {
  return Boolean(billingMode());
}

/**
 * @param {string} path
 * @param {Record<string, string>} body
 * @param {{idempotencyKey?: string}} [options]
 */
async function stripeRequest(path, body, { idempotencyKey } = {}) {
  const headers = {
    authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
    'content-type': 'application/x-www-form-urlencoded',
    'stripe-version': STRIPE_API_VERSION,
  };
  if (idempotencyKey) headers['idempotency-key'] = idempotencyKey;

  const response = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: 'POST',
    headers,
    body: new URLSearchParams(body),
    cache: 'no-store', signal: AbortSignal.timeout(15000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error?.message || 'Stripe request failed.');
  return result;
}

function applicationUrl() {
  // Never build billing return URLs from an untrusted incoming Host header.
  // Use a reviewed canonical origin; previews require an explicit APP_URL.
  const raw = process.env.APP_URL || (process.env.EYLO_ENVIRONMENT === 'staging'
    ? '' : process.env.VERCEL_PROJECT_PRODUCTION_URL || 'eyloai.vercel.app');
  if (!raw) throw new Error('Staging billing requires an explicit reviewed APP_URL.');
  const candidate = raw.startsWith('https://') ? raw : `https://${raw}`;
  let url;
  try {
    url = new URL(candidate);
  } catch {
    throw new Error('Invalid configured billing return URL.');
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/'
    || (process.env.EYLO_ENVIRONMENT === 'staging' && url.hostname === 'eyloai.vercel.app')) {
    throw new Error('Billing return URL must be a clean HTTPS origin.');
  }
  return url.origin;
}

function checkoutIdempotencyKey(userId, plan) {
  const fiveMinuteWindow = Math.floor(Date.now() / 300000);
  return crypto
    .createHash('sha256')
    .update(`eylo-checkout:${userId}:${plan}:${fiveMinuteWindow}`)
    .digest('hex');
}

export default async function handler(request, response) {
  if (applyCors(request, response, ["GET","POST"])) return;
  response.setHeader('Cache-Control', 'private, no-store');
  if (!['GET', 'POST'].includes(request.method)) {
    response.setHeader('Allow', 'GET, POST');
    return response.status(405).json({ error: 'Method not allowed.' });
  }

  // An unaudited deployment must never initiate a Stripe API write, even if
  // server secrets were accidentally configured in production.
  if (request.method === 'POST' && !stripeConfigured()) {
    return response.status(503).json({
      error: 'Paid plans are not open yet.',
      code: 'BILLING_TEST_DISABLED',
    });
  }

  if (!readSupabaseApiConfig().hasPublicConfig) {
    return response.status(503).json({
      error: 'Billing is awaiting verified authentication configuration.',
      code: 'SUPABASE_NOT_CONFIGURED',
    });
  }

  try {
    const auth = await identity(request.headers?.authorization);
    if (!auth) return response.status(401).json({ error: 'Authentication required.' });

    const plan = Object.hasOwn(PLANS, auth.entitlement.plan) ? auth.entitlement.plan : 'free';
    if (request.method === 'GET') {
      return response.status(200).json({
        plan,
        subscription_status: auth.entitlement.subscription_status || (plan === 'free' ? 'active' : 'unknown'),
        renewal_at: auth.entitlement.subscription_renewal_at || '',
        limits: PLANS[plan],
        billing_configured: stripeConfigured(),
        billing_mode: billingMode(),
        ...subscriptionControls(auth.entitlement),
      });
    }

    if (!stripeConfigured()) {
      return response.status(503).json({
        error: 'Billing is not configured yet. Add the Stripe price, webhook and Supabase server environment variables.',
        code: 'BILLING_NOT_CONFIGURED',
      });
    }

    const action = String(request.body?.action || 'checkout');
    if (!['checkout', 'portal'].includes(action)) return response.status(400).json({ error: 'Unsupported billing action.' });
    const appUrl = applicationUrl();

    if (action === 'portal') {
      if (!subscriptionControls(auth.entitlement).can_manage_subscription) {
        return response.status(400).json({ error: 'No Stripe customer is linked to this account.' });
      }
      const portal = await stripeRequest('billing_portal/sessions', {
        customer: auth.entitlement.stripe_customer_id,
        return_url: `${appUrl}/pricing`,
      });
      return response.status(200).json({ url: requireStripeRedirect(portal.url, 'portal') });
    }

    const requestedPlan = String(request.body?.plan || '');
    if (!['pro', 'founder'].includes(requestedPlan)) {
      return response.status(400).json({ error: 'Choose a valid paid plan.' });
    }
    // An existing active subscription must be managed in Stripe's portal.
    // Starting another Checkout Session could charge the same user twice.
    if (subscriptionControls(auth.entitlement).checkout_blocked) {
      return response.status(409).json({
        error: 'An existing subscription is linked to this account. Use Manage subscription to change or review it.',
        code: 'EXISTING_SUBSCRIPTION',
      });
    }

    const priceId = requestedPlan === 'pro'
      ? process.env.STRIPE_PRO_PRICE_ID
      : process.env.STRIPE_FOUNDER_PRICE_ID;

    const body = {
      mode: 'subscription',
      integration_identifier: CHECKOUT_INTEGRATION_IDENTIFIER,
      'line_items[0][price]': priceId,
      'line_items[0][quantity]': '1',
      client_reference_id: auth.user.id,
      customer_email: auth.user.email || '',
      success_url: `${appUrl}/pricing?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl}/pricing?checkout=cancelled`,
      'metadata[user_id]': auth.user.id,
      'metadata[plan]': requestedPlan,
      'subscription_data[metadata][user_id]': auth.user.id,
      'subscription_data[metadata][plan]': requestedPlan,
      allow_promotion_codes: 'true',
    };
    if (auth.entitlement.stripe_customer_id) {
      delete body.customer_email;
      body.customer = auth.entitlement.stripe_customer_id;
    }

    const session = await stripeRequest('checkout/sessions', body, {
      idempotencyKey: checkoutIdempotencyKey(auth.user.id, requestedPlan),
    });
    return response.status(200).json({ url: requireStripeRedirect(session.url, 'checkout') });
  } catch (error) {
    // Upstream billing errors may contain customer details or provider data.
    // Log only a bounded error class; the client already receives a generic error.
    const errorClass = ['TimeoutError', 'AbortError', 'TypeError'].includes(error?.name)
      ? error.name : 'Error';
    console.error('Billing endpoint error', { error_class: errorClass });
    return response.status(500).json({ error: 'Billing is temporarily unavailable. Please try again later.' });
  }
}
