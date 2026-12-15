import test from 'node:test';
import assert from 'node:assert/strict';
import { consumeContactQuota, consumeDiscoveryQuota, CONTACT_RATE_LIMIT } from '../server/discovery-rate-limit.mjs';

const env = { VERCEL: '1', VITE_SUPABASE_URL: 'https://eylo-contact-fixture.supabase.co', SUPABASE_SECRET_KEY: 'fixture-only-key' };
const request = { headers: { 'x-vercel-forwarded-for': '203.0.113.12', 'x-forwarded-for': '198.51.100.89' } };

test('contact quota uses the existing atomic RPC with a distinct privacy-preserving subject', async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, body: JSON.parse(options.body), method: options.method });
    return Response.json([{ allowed: true, remaining: 2, retry_after_seconds: 300 }]);
  };
  const contact = await consumeContactQuota(request, { env, fetchImpl, limit: 10000, windowSeconds: 1 });
  const discovery = await consumeDiscoveryQuota(request, { env, fetchImpl });
  assert.equal(contact.allowed, true);
  assert.equal(discovery.allowed, true);
  assert.equal(calls.length, 2);
  assert.ok(calls.every(call => call.url.endsWith('/rpc/consume_discovery_rate_limit') && call.method === 'POST'));
  assert.equal(calls[0].body.p_limit, CONTACT_RATE_LIMIT.limit);
  assert.equal(calls[0].body.p_window_seconds, CONTACT_RATE_LIMIT.windowSeconds);
  assert.equal(calls[0].body.p_limit, 3);
  assert.equal(calls[0].body.p_window_seconds, 3600);
  assert.match(calls[0].body.p_subject_hash, /^[a-f0-9]{64}$/);
  assert.notEqual(calls[0].body.p_subject_hash, calls[1].body.p_subject_hash);
  assert.ok(!JSON.stringify(calls).includes('203.0.113.12'));
});

test('contact quota rejects gateway failure without retrying and never falls back to an in-memory limiter', async () => {
  let calls = 0;
  const fetchImpl = async () => { calls++; return new Response('unavailable', { status: 503 }); };
  assert.deepEqual(await consumeContactQuota(request, { env, fetchImpl }), { status: 'unavailable' });
  assert.equal(calls, 1);
  assert.deepEqual(await consumeContactQuota({ headers: {} }, { env, fetchImpl }), { status: 'unavailable' });
  assert.equal(calls, 1);
});
