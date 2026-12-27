import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import handler from '../server/admin-analytics.js';
import { validWorkspaceAnalyticsPayload, projectWorkspaceAnalytics } from '../src/lib/analytics-readiness.mjs';

const analyticsEnvKeys = [
  'EYLO_ANALYTICS_ENABLED',
  'VITE_SUPABASE_URL',
  'SUPABASE_PUBLISHABLE_KEY',
  'SUPABASE_ANON_KEY',
  'VITE_SUPABASE_ANON_KEY',
];
const priorEnv = Object.fromEntries(analyticsEnvKeys.map(key => [key, process.env[key]]));
const priorFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = priorFetch;
  for (const key of analyticsEnvKeys) {
    if (priorEnv[key] === undefined) delete process.env[key];
    else process.env[key] = priorEnv[key];
  }
});

function clearAnalyticsEnv() {
  for (const key of analyticsEnvKeys) delete process.env[key];
}

function configureAnalytics() {
  process.env.EYLO_ANALYTICS_ENABLED = '1';
  process.env.VITE_SUPABASE_URL = 'https://test-project.supabase.co';
  process.env.SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_disposable';
}

function response() {
  return {
    statusCode: 200, body: null, headers: {},
    setHeader(k, v) { this.headers[k] = v; },
    status(n) { this.statusCode = n; return this; },
    json(data) { this.body = data; return this; },
  };
}

function payload() {
  return {
    scope: 'personal',
    institution_id: 'test-only',
    institution_name: 'Research workspace',
    members: 1,
    ai_actions_this_month: 2,
    generated_at: '2026-11-06T00:00:00Z',
    counts: {
      projects: 0, saved_papers: 1, saved_researchers: 0,
      saved_opportunities: 0, meetings: 0, watchlists: 0,
    },
  };
}

test('disabled Analytics rejects authorized calls without accessing Supabase', async () => {
  clearAnalyticsEnv();
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw Error('No database calls allowed'); };
  const res = response();
  await handler({ method: 'GET', headers: { authorization: 'Bearer disposable-token' } }, res);
  assert.equal(res.statusCode, 503);
  assert.equal(res.body.code, 'ANALYTICS_NOT_ENABLED');
  assert.equal(res.headers['Cache-Control'], 'private, no-store');
  assert.equal(calls, 0);
});

test('enabled Analytics without explicit Supabase config fails closed without network access', async () => {
  clearAnalyticsEnv();
  process.env.EYLO_ANALYTICS_ENABLED = '1';
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw Error('No database calls allowed'); };
  const res = response();
  await handler({ method: 'GET', headers: { authorization: 'Bearer disposable-token' } }, res);
  assert.equal(res.statusCode, 503);
  assert.equal(res.body.code, 'ANALYTICS_NOT_CONFIGURED');
  assert.equal(res.headers['Cache-Control'], 'private, no-store');
  assert.equal(calls, 0);
});

test('missing or invalid authentication never makes a database call', async () => {
  configureAnalytics();
  globalThis.fetch = async () => { throw Error('No upstream call allowed'); };
  for (const headers of [{}, { authorization: 'Bearer ' }, { authorization: 'Basic wrong' }]) {
    const res = response();
    await handler({ method: 'GET', headers }, res);
    assert.equal(res.statusCode, 401);
    assert.equal(res.headers['Cache-Control'], 'private, no-store');
  }
});

test('invalid Supabase URL fails closed without network access', async () => {
  configureAnalytics();
  process.env.VITE_SUPABASE_URL = 'https://not-supabase.example';
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw Error('No database calls allowed'); };
  const res = response();
  await handler({ method: 'GET', headers: { authorization: 'Bearer disposable-token' } }, res);
  assert.equal(res.statusCode, 503);
  assert.equal(res.body.code, 'ANALYTICS_NOT_CONFIGURED');
  assert.equal(calls, 0);
});

test('analytics refuses Supabase URLs with userinfo, ports, paths, queries or fragments', async () => {
  configureAnalytics();
  let requests = 0;
  globalThis.fetch = async () => { requests++; throw Error('Must not forward user bearer'); };
  for (const url of [
    'https://user:pass@test-project.supabase.co',
    'https://test-project.supabase.co:8443',
    'https://test-project.supabase.co/custom-path',
    'https://test-project.supabase.co?redirect=1',
    'https://test-project.supabase.co/#fragment',
    'http://test-project.supabase.co',
  ]) {
    process.env.VITE_SUPABASE_URL = url;
    const res = response();
    await handler({ method: 'GET', headers: { authorization: 'Bearer disposable-token' } }, res);
    assert.equal(res.statusCode, 503, url);
    assert.equal(res.body.code, 'ANALYTICS_NOT_CONFIGURED', url);
  }
  assert.equal(requests, 0);
});

test('explicitly configured analytics delegates to same-user Supabase RPC and retains no-store', async () => {
  configureAnalytics();
  let called = 0;
  globalThis.fetch = async (url, opts) => {
    called++;
    assert.equal(String(url), 'https://test-project.supabase.co/rest/v1/rpc/get_workspace_analytics');
    assert.equal(opts.method, 'POST');
    assert.equal(opts.headers.authorization, 'Bearer disposable-token');
    assert.equal(opts.headers.apikey, 'sb_publishable_disposable');
    assert.equal(opts.cache, 'no-store');
    assert.equal(opts.redirect, 'error');
    return { ok: true, status: 200, json: async () => payload() };
  };
  const res = response();
  await handler({ method: 'GET', headers: { authorization: 'Bearer disposable-token' } }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, payload());
  assert.equal(res.headers['Cache-Control'], 'private, no-store');
  assert.equal(called, 1);
});

test('malformed successful RPC responses are rejected rather than displayed', async () => {
  configureAnalytics();
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ counts: {} }) });
  const res = response();
  await handler({ method: 'GET', headers: { authorization: 'Bearer disposable-token' } }, res);
  assert.equal(res.statusCode, 502);
  assert.equal(res.body.code, 'ANALYTICS_INVALID_RESPONSE');
  assert.equal(res.headers['Cache-Control'], 'private, no-store');
  assert.equal(validWorkspaceAnalyticsPayload({ counts: {} }), false);
  assert.equal(validWorkspaceAnalyticsPayload(payload()), true);
});

test('upstream permission failures are not treated as empty analytics', async () => {
  configureAnalytics();
  globalThis.fetch = async () => ({ ok: false, status: 403, json: async () => ({ error: 'Forbidden' }) });
  const res = response();
  await handler({ method: 'GET', headers: { authorization: 'Bearer disposable-token' } }, res);
  assert.equal(res.statusCode, 403);
  assert.equal(res.headers['Cache-Control'], 'private, no-store');
});


test('analytics timestamps retain explicit offsets and interpret canonical database timestamps as UTC', () => {
  for (const [generated_at, expected] of [
    ['2026-12-16T08:30:00', '2026-12-16T08:30:00Z'],
    ['2026-12-16T08:30:00.123456', '2026-12-16T08:30:00.123456Z'],
    ['2026-12-16T08:30:00Z', '2026-12-16T08:30:00Z'],
    ['2026-12-16T10:30:00+02:00', '2026-12-16T10:30:00+02:00'],
    ['2024-02-29T00:00:00', '2024-02-29T00:00:00Z'],
  ]) {
    const value = {...payload(), generated_at};
    assert.equal(validWorkspaceAnalyticsPayload(value), true);
    assert.equal(projectWorkspaceAnalytics(value).generated_at, expected);
    assert.equal(Date.parse(projectWorkspaceAnalytics(value).generated_at), Date.parse(expected));
  }
  for (const generated_at of ['2026-02-29T00:00:00Z', '2026-04-31T12:00:00Z',
    '2026-12-16T24:00:00Z', '2026-12-16T12:60:00Z', '2026-12-16T12:00:60Z',
    '2026-12-16T12:00', '2026-12-16T12:00:00+25:00', ['2026-12-16T12:00:00Z']]) {
    const value = {...payload(), generated_at};
    assert.equal(validWorkspaceAnalyticsPayload(value), false);
    assert.throws(() => projectWorkspaceAnalytics(value), /invalid response/);
  }
});

test('analytics API normalizes canonical SQL UTC timestamps and omits undocumented metadata', async () => {
  configureAnalytics();
  globalThis.fetch = async () => ({ok:true,status:200,json:async()=>({
    ...payload(), generated_at:'2026-12-16T08:30:00.123456', private_metadata:'not an aggregate',
    counts: {...payload().counts, unexpected: 123},
  })});
  const res = response();
  await handler({method:'GET',headers:{authorization:'Bearer disposable-token'}},res);
  assert.equal(res.statusCode,200);
  assert.equal(res.body.generated_at,'2026-12-16T08:30:00.123456Z');
  assert.equal('private_metadata' in res.body,false);
  assert.equal('unexpected' in res.body.counts,false);
  assert.equal(res.headers['Cache-Control'],'private, no-store');
});
