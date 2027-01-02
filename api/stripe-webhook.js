import crypto from 'node:crypto';
import { readSupabaseApiConfig } from '../server/supabase-config.mjs';
import { billingMode } from '../server/billing-activation.mjs';
const MAX_WEBHOOK_BODY_BYTES = 1024 * 1024; // Reject unusually large webhook requests before parsing.
const USER_ID_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const config = {
  api: { bodyParser: false },
};

async function rawBody(request) {
  const chunks = [];
  let totalBytes = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buffer.length;
    if (totalBytes > MAX_WEBHOOK_BODY_BYTES) {
      throw Object.assign(new Error('Stripe webhook payload exceeds size limit.'), { statusCode: 413 });
    }
    chunks.push(buffer);
  }
  return Buffer.concat(chunks, totalBytes).toString('utf8');
}

function verifySignature(payload, header, secret) {
  if (typeof header !== 'string' || !header || !secret) return false;

  let timestamp = '';
  const signatures = [];
  for (const part of header.split(',')) {
    const separator = part.indexOf('=');
    if (separator < 1) continue;
    const key = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    if (key === 't') timestamp = value;
    if (key === 'v1') signatures.push(value);
  }

  const timestampNumber = Number(timestamp);
  if (!Number.isFinite(timestampNumber) || signatures.length === 0) return false;
  if (Math.abs(Date.now() / 1000 - timestampNumber) > 300) return false;

  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${payload}`)
    .digest('hex');
  const expectedBuffer = Buffer.from(expected, 'hex');

  return signatures.some((signature) => {
    const actualBuffer = Buffer.from(signature, 'hex');
    return actualBuffer.length === expectedBuffer.length
      && crypto.timingSafeEqual(actualBuffer, expectedBuffer);
  });
}

function serverHeaders(key) {
  const headers = {
    apikey: key,
    accept: 'application/json',
    'content-type': 'application/json',
  };
  if (!key.startsWith('sb_')) headers.authorization = `Bearer ${key}`;
  return headers;
}

async function applyEntitlement(event, userId, entitlement) {
  const config = readSupabaseApiConfig();
  if (!config.hasServerConfig) throw new Error('An explicit Supabase project URL and server key are required.');
  const serviceKey = config.serverKey;

  const rpcResponse = await fetch(
    `${config.url}/rest/v1/rpc/apply_billing_entitlement`,
    {
      method: 'POST',
      headers: serverHeaders(serviceKey),
      cache: 'no-store', signal: AbortSignal.timeout(15000),
      body: JSON.stringify({
        p_event_id: event.id,
        p_event_type: event.type,
        p_event_created_at: Number(event.created || 0),
        p_user_id: userId,
        p_plan: entitlement.plan,
        p_subscription_status: entitlement.subscription_status,
        p_stripe_customer_id: entitlement.stripe_customer_id || null,
        p_stripe_subscription_id: entitlement.stripe_subscription_id || null,
        p_subscription_renewal_at: entitlement.subscription_renewal_at || null,
      }),
    },
  );

  if (!rpcResponse.ok) {
    const detail = await rpcResponse.json().catch(() => ({}));
    throw new Error(detail.message || 'Could not persist the Stripe entitlement.');
  }
}

function objectId(value, prefix) {
  const id = typeof value === 'string' ? value : value?.id;
  return typeof id === 'string' && new RegExp(`^${prefix}_[A-Za-z0-9]+$`).test(id)
    ? id
    : null;
}

function verifiedStripeUserId(value) {
  const userId = typeof value === 'string' ? value.trim() : '';
  return USER_ID_UUID.test(userId) ? userId : null;
}

function verifiedCheckoutUserId(session) {
  const clientReferenceId = typeof session.client_reference_id === 'string'
    ? session.client_reference_id.trim() : '';
  const metadataUserId = typeof session.metadata?.user_id === 'string'
    ? session.metadata.user_id.trim() : '';

  // Our checkout endpoint writes both fields from the authenticated user. A
  // disagreement is malformed for EYLO and must never choose one identity by
  // precedence; doing so could attach a signed event to the wrong account.
  if (clientReferenceId && metadataUserId && clientReferenceId !== metadataUserId) return null;
  return verifiedStripeUserId(clientReferenceId || metadataUserId);
}

// The billed price is authoritative: Checkout metadata does not change when a
// plan is switched in the Stripe customer portal. An unknown price grants nothing.
function subscribedPlan(subscription) {
  const prices = new Map();
  if (process.env.STRIPE_PRO_PRICE_ID) prices.set(process.env.STRIPE_PRO_PRICE_ID, 'pro');
  if (process.env.STRIPE_FOUNDER_PRICE_ID) prices.set(process.env.STRIPE_FOUNDER_PRICE_ID, 'founder');
  const items = subscription.items?.data;
  if (prices.size && Array.isArray(items) && items.length) {
    const matched = items.map((item) => prices.get(item?.price?.id)).filter(Boolean);
    return matched.includes('founder') ? 'founder' : matched[0] || 'free';
  }
  const metadataPlan = subscription.metadata?.plan;
  return ['pro', 'founder'].includes(metadataPlan) ? metadataPlan : 'free';
}

function subscriptionEntitlement(subscription) {
  const status = subscription.status || 'unknown';
  const active = ['active', 'trialing'].includes(status);
  // API versions from 2025-03-31 report the period on each item.
  const periodEnd = subscription.current_period_end
    || subscription.items?.data?.[0]?.current_period_end;
  return {
    plan: active ? subscribedPlan(subscription) : 'free',
    subscription_status: status,
    stripe_customer_id: objectId(subscription.customer, 'cus'),
    stripe_subscription_id: objectId(subscription.id, 'sub'),
    subscription_renewal_at: Number.isFinite(periodEnd) && periodEnd > 0
      ? new Date(periodEnd * 1000).toISOString()
      : null,
  };
}

export default async function handler(request, response) {
  if (request.method !== 'POST') return response.status(405).json({ error: 'Method not allowed.' });

  const mode = billingMode();
  if (!mode) {
    return response.status(503).json({ error: 'Stripe webhooks are not enabled for this environment.' });
  }

  try {
    const payload = await rawBody(request);
    if (!verifySignature(payload, request.headers['stripe-signature'], process.env.STRIPE_WEBHOOK_SECRET)) {
      return response.status(400).json({ error: 'Invalid Stripe signature.' });
    }

    let event;
    try {
      event = JSON.parse(payload);
    } catch {
      return response.status(400).json({ error: 'Invalid Stripe event JSON.' });
    }
    if (!event || typeof event !== 'object' || Array.isArray(event)
      || typeof event.id !== 'string' || !event.id
      || typeof event.type !== 'string' || !event.type
      // A test event must never change a paying account, nor a live one a test account.
      || event.livemode !== (mode === 'live')) {
      return response.status(400).json({ error: 'Invalid Stripe event.' });
    }

    const object = event.data?.object || {};

    if (['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(event.type)) {
      const userId = verifiedCheckoutUserId(object);
      const plan = object.metadata?.plan;
      const customerId = objectId(object.customer, 'cus');
      const subscriptionId = objectId(object.subscription, 'sub');
      const completedSubscriptionCheckout = object.mode === 'subscription'
        && Boolean(customerId)
        && Boolean(subscriptionId)
        && ['paid', 'no_payment_required'].includes(object.payment_status);
      if (userId && ['pro', 'founder'].includes(plan) && completedSubscriptionCheckout) {
        await applyEntitlement(event, userId, {
          plan,
          subscription_status: 'active',
          stripe_customer_id: customerId,
          stripe_subscription_id: subscriptionId,
          subscription_renewal_at: null,
        });
      }
    }

    if ([
      'customer.subscription.created',
      'customer.subscription.updated',
      'customer.subscription.deleted',
    ].includes(event.type)) {
      const userId = verifiedStripeUserId(object.metadata?.user_id);
      const entitlement = subscriptionEntitlement(object);
      if (userId && entitlement.stripe_customer_id && entitlement.stripe_subscription_id) {
        await applyEntitlement(event, userId, entitlement);
      }
    }

    return response.status(200).json({ received: true });
  } catch (error) {
    if (error?.statusCode === 413) return response.status(413).json({ error: 'Webhook payload too large.' });
    // Never log provider or database exception messages: they can carry
    // customer details, authorization material or webhook payload fragments.
    const errorClass = ['TypeError', 'TimeoutError', 'AbortError'].includes(error?.name)
      ? error.name : 'Error';
    console.error('Stripe webhook error', { error_class: errorClass });
    return response.status(500).json({ error: 'Webhook processing failed.' });
  }
}
