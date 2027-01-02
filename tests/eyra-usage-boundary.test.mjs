import test from 'node:test';
import assert from 'node:assert/strict';
import { usageState, reserveUsage, releaseUsage } from '../server/eyra-usage-boundary.mjs';

const identity = { user: { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' },
  entitlement: { plan: 'free' },
  supabaseUrl: 'https://stagingstagingstagi.supabase.co', serverKey: 'sb_secret_fixture' };

test('usage allowance is bounded and defaults to free when billing is unconfigured', () => {
  const result = usageState(identity);
  assert.equal(result.plan, 'free');
  assert.match(result.month, /^\d{4}-\d{2}$/);
  assert.equal(typeof result.limit, 'number');
  assert.ok(result.limit > 0);
});

test('usage reservation uses only verified server owner and never refunds a denied request', async () => {
  const prev = globalThis.fetch; let calls = 0;
  globalThis.fetch = async (url, options) => {
    calls++;
    assert.match(url, /\/rest\/v1\/rpc\/reserve_eyra_usage$/);
    const payload = JSON.parse(options.body);
    assert.equal(payload.p_user_id, identity.user.id);
    assert.match(payload.p_action_id, /^[0-9a-f-]{36}$/);
    assert.equal(options.headers.apikey, identity.serverKey);
    return new Response(JSON.stringify({ allowed: false, used: 17 }), { status: 200 });
  };
  try {
    const reservation = await reserveUsage(identity, usageState(identity));
    assert.equal(reservation.allowed, false);
    assert.equal(reservation.actionId, null);
    await releaseUsage(reservation);
    assert.equal(calls, 1);
  } finally { globalThis.fetch = prev; }
});

test('confirmed reservation has stable action id passed to exact release RPC', async () => {
  const prev = globalThis.fetch; let reservedId;
  globalThis.fetch = async (url, options) => {
    const body = JSON.parse(options.body);
    if (url.endsWith('/reserve_eyra_usage')) {
      reservedId = body.p_action_id;
      return new Response('{"allowed":true,"used":1}', { status: 200 });
    }
    assert.ok(url.endsWith('/release_eyra_usage'));
    assert.equal(body.p_action_id, reservedId);
    return new Response('{}', { status: 200 });
  };
  try {
    const reservation = await reserveUsage(identity, usageState(identity));
    assert.equal(reservation.allowed, true);
    assert.equal(reservation.actionId, reservedId);
    await releaseUsage(reservation);
  } finally { globalThis.fetch = prev; }
});

test('malformed, incomplete or failed usage reservations fail closed before any model action', async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  const invalidResponses = [
    Response.json([{ allowed: true, used: 0 }]),
    Response.json([{ allowed: true, used: usageState(identity).limit + 1 }]),
    new Response('{broken', { status: 200 }),
    new Response(JSON.stringify({ allowed: true, used: 'bad' }), { status: 200 }),
    new Response(JSON.stringify({ allowed: true, used: '1' }), { status: 200 }),
    new Response(JSON.stringify({ allowed: 'true', used: 1 }), { status: 200 }),
    new Response(JSON.stringify({ allowed: true, used: -1 }), { status: 200 }),
    new Response(JSON.stringify([{ allowed: true, used: 1 }, { allowed: true, used: 2 }]), { status: 200 }),
    new Response('{}', { status: 503 }),
  ];
  for (const response of invalidResponses) {
    globalThis.fetch = async () => response;
    await assert.rejects(() => reserveUsage(identity, usageState(identity)), error => error.code === 'USAGE_CONTROLS_UNAVAILABLE');
  }
  globalThis.fetch = async () => { throw new Error('simulated unavailable provider'); };
  await assert.rejects(() => reserveUsage(identity, usageState(identity)), error => error.code === 'USAGE_CONTROLS_UNAVAILABLE');
});

test('an exhausted free pool stops free accounts before an action is recorded, and never paid ones', async (t) => {
  const originalFetch = globalThis.fetch;
  const originalPool = process.env.EYRA_FREE_POOL_ACTIONS;
  t.after(() => {
    globalThis.fetch = originalFetch;
    if (originalPool === undefined) delete process.env.EYRA_FREE_POOL_ACTIONS; else process.env.EYRA_FREE_POOL_ACTIONS = originalPool;
  });
  process.env.EYRA_FREE_POOL_ACTIONS = '100';
  const calls = [];
  const serve = (head) => {
    calls.length = 0;
    globalThis.fetch = async (url, options) => {
      calls.push(options.method);
      return options.method === 'HEAD' ? head() : Response.json({ allowed: true, used: 1 });
    };
  };
  const count = (range, status = 206) => () => new Response(null, { status, headers: range ? { 'content-range': range } : {} });
  const free = usageState(identity);

  serve(count('0-0/100'));
  const refused = await reserveUsage(identity, free);
  assert.equal(refused.allowed, false);
  assert.equal(refused.poolExhausted, true);
  assert.deepEqual(calls, ['HEAD']);

  serve(count('0-0/99'));
  assert.equal((await reserveUsage(identity, free)).allowed, true);
  serve(count('*/0', 416));
  assert.equal((await reserveUsage(identity, free)).allowed, true);

  serve(count('0-0/5000'));
  assert.equal((await reserveUsage(identity, { ...free, plan: 'pro', limit: 400 })).allowed, true);
  assert.deepEqual(calls, ['POST']);

  for (const broken of [count(null), count('0-0/*'), count('0-0/1', 503)]) {
    serve(broken);
    await assert.rejects(() => reserveUsage(identity, free), { code: 'USAGE_CONTROLS_UNAVAILABLE' });
    assert.deepEqual(calls, ['HEAD']);
  }
});
