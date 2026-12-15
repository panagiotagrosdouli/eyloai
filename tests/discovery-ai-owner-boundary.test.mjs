import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sessionRequest } from '../src/lib/auth/sessionRequest.mjs';

function fixture(initialOwner = 'owner-a') {
  let owner = initialOwner;
  let listener;
  const calls = { fetch: 0, validate: 0, cleanup: 0 };
  const auth = {
    getSession: async () => ({ data: { session: owner ? { user: { id: owner }, access_token: 'mock-' + owner } : null } }),
    onAuthStateChange: callback => {
      listener = callback;
      return { data: { subscription: { unsubscribe: () => { calls.cleanup++; } } } };
    },
  };
  return {
    calls, auth,
    switchOwner(next) {
      owner = next;
      listener?.(next ? 'SIGNED_IN' : 'SIGNED_OUT', next ? { user: { id: next } } : null);
    },
    getUsableSession: async ({ expectedUserId }) => {
      calls.validate++;
      assert.equal(expectedUserId, owner);
      return { user: { id: owner }, access_token: 'mock-' + owner };
    },
    invalidateAuthentication: async () => assert.fail('Unexpected invalidation'),
  };
}

test('discovery cannot start an AI phase under a different account', async () => {
  const f = fixture('owner-b');
  await assert.rejects(sessionRequest('/api/eyra', {}, {
    ...f, expectedUserId: 'owner-a', fetchImpl: async () => { f.calls.fetch++; assert.fail('Foreign request'); },
  }), { code: 'SESSION_CHANGED' });
  assert.deepEqual(f.calls, { fetch: 0, validate: 0, cleanup: 1 });
});

test('missing session cannot use another account to resume a bound operation', async () => {
  const f = fixture(null);
  await assert.rejects(sessionRequest('/api/eyra', {}, {
    ...f, expectedUserId: 'owner-a', fetchImpl: async () => assert.fail('Unexpected request'),
  }), { code: 'SESSION_CHANGED' });
  assert.deepEqual(f.calls, { fetch: 0, validate: 0, cleanup: 1 });
});

test('matching owner uses only its token, retaining legacy unbound calls', async () => {
  for (const expectedUserId of ['owner-a', undefined]) {
    const f = fixture();
    const response = await sessionRequest('/api/eyra', {}, {
      ...f, expectedUserId, fetchImpl: async (_url, options) => {
        f.calls.fetch++;
        assert.equal(options.headers.get('authorization'), 'Bearer mock-owner-a');
        return new Response('ok');
      },
    });
    assert.equal(await response.text(), 'ok');
    assert.deepEqual(f.calls, { fetch: 1, validate: 1, cleanup: 1 });
  }
});

test('account switch between analysis and evidence review blocks second request', async () => {
  const f = fixture();
  const deps = { ...f, expectedUserId: 'owner-a', fetchImpl: async () => { f.calls.fetch++; return new Response('analysis'); } };
  const response = await sessionRequest('/api/eyra', {}, deps);
  assert.equal(await response.text(), 'analysis');
  f.switchOwner('owner-b');
  await assert.rejects(sessionRequest('/api/eyra', {}, deps), { code: 'SESSION_CHANGED' });
  assert.deepEqual(f.calls, { fetch: 1, validate: 1, cleanup: 2 });
});

test('an in-flight account switch aborts rather than replaying under the new owner', async () => {
  const f = fixture();
  await assert.rejects(sessionRequest('/api/eyra', {}, {
    ...f, expectedUserId: 'owner-a', fetchImpl: async () => {
      f.calls.fetch++;
      f.switchOwner('owner-b');
      return new Response(null, { status: 401 });
    },
  }), { code: 'SESSION_CHANGED' });
  assert.deepEqual(f.calls, { fetch: 1, validate: 1, cleanup: 1 });
});

test('both discovery model phases forward the original owner through the authenticated transport', () => {
  const engine = readFileSync(new URL('../src/lib/eyra-engine.js', import.meta.url), 'utf8');
  const intel = readFileSync(new URL('../src/lib/eyra-intelligence.js', import.meta.url), 'utf8');
  const api = readFileSync(new URL('../src/lib/protected-api.js', import.meta.url), 'utf8');
  const home = readFileSync(new URL('../src/pages/Home.jsx', import.meta.url), 'utf8');
  assert.equal((engine.match(/expected_user_id: ownerId/g) || []).length, 2);
  assert.match(intel, /expected_user_id: expectedUserId/);
  assert.match(intel, /previewWriteActions, expectedUserId\);/);
  assert.match(intel, /\}, expectedUserId\);/);
  assert.match(api, /invalidateAuthentication, expectedUserId,/);
  assert.equal((home.match(/expectedUserId: ownerId, signal: controller.signal/g) || []).length, 2);
});
