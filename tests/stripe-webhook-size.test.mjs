import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import handler from '../api/stripe-webhook.js';

function request(body, signature = 't=1,v1=invalid') {
  return {
    method: 'POST',
    headers: { 'stripe-signature': signature },
    async *[Symbol.asyncIterator]() {
      yield body;
    },
  };
}

function response() {
  return {
    code: null,
    payload: null,
    status(code) { this.code = code; return this; },
    json(value) { this.payload = value; return this; },
  };
}

function signedRequest(event, secret) {
  const signedEvent = { created: Math.floor(Date.now() / 1000), ...event };
  const payload = JSON.stringify(signedEvent);
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = crypto.createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest('hex');
  return request(Buffer.from(payload), `t=${timestamp},v1=${signature}`);
}

async function withWebhookConfig(t, run) {
  const originalEnv = {
    STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET,
    VITE_SUPABASE_URL: process.env.VITE_SUPABASE_URL,
    SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
  };
  const originalFetch = globalThis.fetch;
  const secret = 'disposable-signature-test-secret';
  process.env.STRIPE_WEBHOOK_SECRET = secret;
  process.env.VITE_SUPABASE_URL = 'https://eylofixtureproject.supabase.co';
  process.env.SUPABASE_SECRET_KEY = 'test-service-role-key';
  t.after(() => {
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    globalThis.fetch = originalFetch;
  });
  return run(secret);
}

test('Stripe webhook rejects oversized raw payloads before signature processing', async () => {
  const res = response();
  await handler(request(Buffer.alloc(1024 * 1024 + 1, 'a')), res);
  assert.equal(res.code, 413);
  assert.deepEqual(res.payload, { error: 'Webhook payload too large.' });
});

test('Stripe webhook still rejects untrusted signatures on ordinary payloads', async () => {
  const res = response();
  await handler(request(Buffer.from('{"id":"evt_test","type":"ping"}')), res);
  assert.equal(res.code, 400);
  assert.deepEqual(res.payload, { error: 'Invalid Stripe signature.' });
});

test('Stripe webhook accepts valid signed small events without database updates', async () => {
  const previous = process.env.STRIPE_WEBHOOK_SECRET;
  const secret = 'test-only-secret';
  process.env.STRIPE_WEBHOOK_SECRET = secret;
  try {
    const payload = JSON.stringify({ id: 'evt_test', type: 'ping', data: { object: {} } });
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = crypto.createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest('hex');
    const res = response();
    await handler(request(Buffer.from(payload), `t=${timestamp},v1=${signature}`), res);
    assert.equal(res.code, 200);
    assert.deepEqual(res.payload, { received: true });
  } finally {
    if (previous === undefined) delete process.env.STRIPE_WEBHOOK_SECRET;
    else process.env.STRIPE_WEBHOOK_SECRET = previous;
  }
});

test('a correctly signed but malformed JSON event fails with 400, not a retryable 500', async () => {
  const previous = process.env.STRIPE_WEBHOOK_SECRET;
  const secret = 'disposable-signature-test-secret';
  process.env.STRIPE_WEBHOOK_SECRET = secret;
  try {
    const payload = '{not valid json';
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = crypto.createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest('hex');
    const res = response();
    await handler(request(Buffer.from(payload), `t=${timestamp},v1=${signature}`), res);
    assert.equal(res.code, 400);
    assert.deepEqual(res.payload, { error: 'Invalid Stripe event JSON.' });
  } finally {
    if (previous === undefined) delete process.env.STRIPE_WEBHOOK_SECRET;
    else process.env.STRIPE_WEBHOOK_SECRET = previous;
  }
});

test('malformed Stripe signature header types fail authentication cleanly', async () => {
  const res = response();
  await handler(request(Buffer.from('{}'), ['t=1', 'v1=invalid']), res);
  assert.equal(res.code, 400);
  assert.deepEqual(res.payload, { error: 'Invalid Stripe signature.' });
});

test('signed array or null events are rejected before entitlement processing', async () => {
  const previous = process.env.STRIPE_WEBHOOK_SECRET;
  const secret = 'disposable-signature-test-secret';
  process.env.STRIPE_WEBHOOK_SECRET = secret;
  try {
    for (const payload of ['[]', 'null']) {
      const timestamp = Math.floor(Date.now() / 1000);
      const signature = crypto.createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest('hex');
      const res = response();
      await handler(request(Buffer.from(payload), `t=${timestamp},v1=${signature}`), res);
      assert.equal(res.code, 400);
      assert.deepEqual(res.payload, { error: 'Invalid Stripe event.' });
    }
  } finally {
    if (previous === undefined) delete process.env.STRIPE_WEBHOOK_SECRET;
    else process.env.STRIPE_WEBHOOK_SECRET = previous;
  }
});

test('checkout entitlement requires a matching UUID owner and completed subscription session', async (t) => {
  await withWebhookConfig(t, async (secret) => {
    let rpcCalls = 0;
    globalThis.fetch = async () => {
      rpcCalls += 1;
      return new Response(null, { status: 204 });
    };

    const baseSession = {
      client_reference_id: '123e4567-e89b-42d3-a456-426614174000',
      mode: 'subscription',
      payment_status: 'paid',
      customer: 'cus_fixture',
      subscription: 'sub_fixture',
      metadata: { user_id: '123e4567-e89b-42d3-a456-426614174000', plan: 'pro' },
    };
    const invalidSessions = [
      { ...baseSession, client_reference_id: 'not-a-uuid' },
      { ...baseSession, metadata: { ...baseSession.metadata, user_id: 'another-user' } },
      { ...baseSession, mode: 'payment' },
      { ...baseSession, subscription: null },
      { ...baseSession, customer: null },
      { ...baseSession, customer: 'malformed-customer' },
      { ...baseSession, subscription: 'malformed-subscription' },
      { ...baseSession, payment_status: 'unpaid' },
    ];

    for (const [index, session] of invalidSessions.entries()) {
      const res = response();
      await handler(signedRequest({
        id: `evt_invalid_${index}`,
        type: 'checkout.session.completed',
        data: { object: session },
      }, secret), res);
      assert.equal(res.code, 200);
      assert.deepEqual(res.payload, { received: true });
    }
    assert.equal(rpcCalls, 0, 'malformed or incomplete checkout sessions must not write entitlement state');

    const valid = response();
    await handler(signedRequest({
      id: 'evt_valid_checkout',
      type: 'checkout.session.completed',
      data: { object: baseSession },
    }, secret), valid);
    assert.equal(valid.code, 200);
    assert.equal(rpcCalls, 1);
  });
});

test('valid checkout entitlement RPC uses the verified account and Stripe identifiers', async (t) => {
  await withWebhookConfig(t, async (secret) => {
    let rpcBody;
    globalThis.fetch = async (_url, options) => {
      rpcBody = JSON.parse(options.body);
      return new Response(null, { status: 204 });
    };
    const owner = '123e4567-e89b-42d3-a456-426614174000';
    const res = response();
    await handler(signedRequest({
      id: 'evt_valid_checkout',
      type: 'checkout.session.completed',
      data: { object: {
        client_reference_id: owner,
        mode: 'subscription',
        payment_status: 'no_payment_required',
        customer: { id: 'cus_fixture' },
        subscription: { id: 'sub_fixture' },
        metadata: { user_id: owner, plan: 'founder' },
      } },
    }, secret), res);
    assert.equal(res.code, 200);
    assert.equal(rpcBody.p_user_id, owner);
    assert.equal(rpcBody.p_plan, 'founder');
    assert.equal(rpcBody.p_subscription_status, 'active');
    assert.equal(rpcBody.p_stripe_customer_id, 'cus_fixture');
    assert.equal(rpcBody.p_stripe_subscription_id, 'sub_fixture');
    assert.equal(rpcBody.p_event_type, 'checkout.session.completed');
  });
});

test('subscription lifecycle events ignore malformed or non-UUID owner metadata', async (t) => {
  await withWebhookConfig(t, async (secret) => {
    let rpcCalls = 0;
    let rpcBody = null;
    globalThis.fetch = async (_url, options) => {
      rpcCalls += 1;
      rpcBody = JSON.parse(options.body);
      return new Response(null, { status: 204 });
    };

    const invalidOwners = [
      { user_id: 'not-a-uuid' },
      { user_id: '' },
      { user_id: '  ' },
      { user_id: 123 },
      { user_id: null },
      { user_id: '123e4567-e89b-42d3-a456-426614174000', customer: null },
      { user_id: '123e4567-e89b-42d3-a456-426614174000', id: 'malformed-subscription' },
    ];
    for (const [index, metadata] of invalidOwners.entries()) {
      const res = response();
      await handler(signedRequest({
        id: `evt_invalid_subscription_owner_${index}`,
        type: 'customer.subscription.updated',
        data: { object: {
          id: metadata.id || 'sub_fixture',
          status: 'active',
          customer: metadata.customer === null ? null : 'cus_fixture',
          metadata: { user_id: metadata.user_id, plan: 'pro' },
        } },
      }, secret), res);
      assert.equal(res.code, 200);
      assert.deepEqual(res.payload, { received: true });
    }

    assert.equal(rpcCalls, 0, 'unverified metadata must never reach the entitlement RPC');

    const valid = response();
    await handler(signedRequest({
      id: 'evt_valid_subscription_owner',
      type: 'customer.subscription.updated',
      data: { object: {
        id: 'sub_fixture',
        status: 'active',
        customer: 'cus_fixture',
        metadata: { user_id: '123e4567-e89b-42d3-a456-426614174000', plan: 'pro' },
      } },
    }, secret), valid);
    assert.equal(valid.code, 200);
    assert.equal(rpcCalls, 1);
    assert.equal(rpcBody.p_user_id, '123e4567-e89b-42d3-a456-426614174000');
    assert.equal(rpcBody.p_stripe_customer_id, 'cus_fixture');
    assert.equal(rpcBody.p_stripe_subscription_id, 'sub_fixture');
  });
});

test('checkout async payment success grants only a completed, identified subscription', async (t) => {
  await withWebhookConfig(t, async (secret) => {
    const calls = [];
    globalThis.fetch = async (_url, options) => {
      calls.push(JSON.parse(options.body));
      return new Response(null, { status: 204 });
    };
    const owner = '123e4567-e89b-42d3-a456-426614174000';
    const baseSession = {
      client_reference_id: owner,
      mode: 'subscription',
      payment_status: 'paid',
      customer: 'cus_fixture',
      subscription: 'sub_fixture',
      metadata: { user_id: owner, plan: 'pro' },
    };
    const res = response();
    await handler(signedRequest({
      id: 'evt_async_payment_success',
      created: 1_764_000_000,
      type: 'checkout.session.async_payment_succeeded',
      data: { object: baseSession },
    }, secret), res);
    assert.equal(res.code, 200);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].p_event_type, 'checkout.session.async_payment_succeeded');
    assert.equal(calls[0].p_event_created_at, 1_764_000_000);

    const failed = response();
    await handler(signedRequest({
      id: 'evt_async_payment_unpaid',
      created: 1_764_000_001,
      type: 'checkout.session.async_payment_succeeded',
      data: { object: { ...baseSession, payment_status: 'unpaid' } },
    }, secret), failed);
    assert.equal(failed.code, 200);
    assert.equal(calls.length, 1);
  });
});
