import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as turn } from 'node:timers/promises';
import handler from '../api/discovery.js';
import { scholarlyResilience } from '../server/scholarly-resilience.mjs';
import { searchAllPapersWithStatus } from '../src/lib/eyra-api.js';
import { formatUnavailableSource, formatRetrievalWarning } from '../src/lib/discovery-source-status.js';

const query = { provider: 'openalex_works', q: 'climate adaptation', limit: '1' };
const paper = { id: 'https://openalex.org/W1234', title: 'Climate adaptation in coastal cities', publication_year: 2025, authorships: [] };
const json = value => Response.json(value);
const hanging = () => new Promise(() => {});

function fixture(t, upstream, overrides = {}) {
  const calls = [];
  const env = { VERCEL: '1', SUPABASE_URL: 'https://discovery-fixture.supabase.co',
    VITE_SUPABASE_URL: 'https://discovery-fixture.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_fixture_only',
    OPENALEX_API_KEY: 'fixture-only-openalex' };
  for (const [key, value] of Object.entries(env)) {
    const before = process.env[key];
    t.after(() => { if (before === undefined) delete process.env[key]; else process.env[key] = before; });
    process.env[key] = value;
  }
  scholarlyResilience.reset();
  t.after(() => scholarlyResilience.reset());
  const routes = {
    consume_discovery_rate_limit: () => json([{ allowed: true, remaining: 1, retry_after_seconds: 0 }]),
    read_scholarly_provider_cache: () => json([]),
    reserve_scholarly_provider_slot: () => json([{ allowed: true, status: 'reserved', lease_id: 'fixture' }]),
    write_scholarly_provider_cache: () => json(true),
    finish_scholarly_provider_request: () => json(true),
    works: upstream,
    ...overrides,
  };
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const url = new URL(input);
    const name = url.pathname.split('/').pop();
    calls.push(name);
    if (name === 'works') {
      assert.equal(url.origin, 'https://api.openalex.org');
      assert.equal(url.searchParams.get('search'), query.q);
      assert.equal(url.searchParams.get('per_page'), '1');
    }
    return routes[name](options);
  });
  const res = {
    headers: {}, writes: 0,
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.writes++; this.body = value; },
    send(value) { this.json(JSON.parse(value.toString())); },
  };
  const done = handler({ method: 'GET', headers: { 'x-vercel-forwarded-for': '203.0.113.1' }, query }, res);
  return { calls, res, done };
}

for (const stage of ['consume_discovery_rate_limit', 'read_scholarly_provider_cache', 'reserve_scholarly_provider_slot', 'works', 'body', 'write_scholarly_provider_cache', 'finish_scholarly_provider_request']) {
  test('one discovery deadline bounds stalled ' + stage, { timeout: 3000 }, async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    let signal, cancelled = false;
    const stall = options => { signal = options.signal; return hanging(); };
    const { calls, done, res } = fixture(t, options => {
      if (stage !== 'body') return json({ results: [paper] });
      signal = options.signal;
      return new Response(new ReadableStream({
        start(controller) { controller.enqueue(new TextEncoder().encode('{"results":[')); },
        cancel() { cancelled = true; },
      }));
    }, { [stage]: stall });
    await turn();
    assert.ok(signal, stage + ' reached');
    t.mock.timers.tick(12_000);
    await done;
    assert.equal(res.statusCode, 504);
    assert.equal(res.body.code, 'SOURCE_TIMEOUT');
    assert.equal(res.body.retryable, true);
    assert.equal(res.headers['cache-control'], 'no-store');
    assert.equal(res.headers['retry-after'], '2');
    assert.equal(res.writes, 1);
    assert.ok(!('results' in res.body));
    assert.doesNotMatch(JSON.stringify(res.body), /fixture/);
    if (stage !== 'finish_scholarly_provider_request') assert.ok(signal.aborted);
    if (stage === 'body') assert.ok(cancelled);
    assert.equal(calls.filter(n => n === stage).length, stage === 'body' ? 0 : 1);
    assert.equal(calls.filter(n => n === 'consume_discovery_rate_limit').length, 1);
    if (['consume_discovery_rate_limit','read_scholarly_provider_cache','reserve_scholarly_provider_slot'].includes(stage)) {
      assert.ok(!calls.includes('works'));
    }
  });
}

for (const status of [200, 429, 503]) {
  test('hosted OpenAlex preserves HTTP ' + status + ' with one provider attempt and no error body leakage', async t => {
    const { done, res, calls } = fixture(t, () => status === 200 ? json({ results: [paper] })
      : new Response('private upstream details', { status, headers: { 'retry-after': '1' } }));
    await done;
    assert.equal(res.statusCode, status);
    assert.equal(calls.filter(n => n === 'works').length, 1);
    assert.equal(calls.filter(n => n === 'finish_scholarly_provider_request').length, 1);
    assert.equal(calls.includes('write_scholarly_provider_cache'), status === 200);
    if (status === 200) assert.deepEqual(res.body.results, [paper]);
    else assert.equal(res.headers['retry-after'], '1');
    assert.doesNotMatch(JSON.stringify(res.body), /private upstream|fixture-only/);
  });
}

test('malformed OpenAlex success is neither cached nor returned as empty research', async t => {
  const { done, res, calls } = fixture(t, () => json({ error: 'private upstream details' }));
  await done;
  assert.equal(res.statusCode, 502);
  assert.equal(res.body.code, 'INVALID_SOURCE_RESPONSE');
  assert.ok(!calls.includes('write_scholarly_provider_cache'));
  assert.doesNotMatch(JSON.stringify(res.body), /private upstream|results/);
});

test('timeout is unavailable, retains other sources and never triggers provider fallback', async t => {
  const requests = [];
  t.mock.method(globalThis, 'fetch', async url => {
    requests.push(String(url));
    if (new URL(url).searchParams.get('provider') === 'crossref') {
      return json({ message: { items: [{ DOI: '10.1234/fixture', title: [paper.title], type: 'journal-article' }] } });
    }
    return Response.json({ code: 'SOURCE_TIMEOUT', error: 'private detail' }, { status: 504 });
  });
  const result = await searchAllPapersWithStatus(query.q, { proxyBaseUrl: 'https://gateway.example' });
  assert.equal(requests.length, 5);
  assert.ok(requests.every(url => url.startsWith('https://gateway.example/api/discovery?')));
  assert.equal(result.available_source_count, 1);
  assert.equal(result.papers.length, 1);
  const source = result.source_status.find(s => s.id === 'openalex');
  assert.equal(source.status, 'unavailable');
  assert.equal(source.error_code, 'SOURCE_TIMEOUT');
  assert.match(formatUnavailableSource(source), /timed out/);
  assert.match(formatRetrievalWarning(result.source_status), /partial/i);
  assert.doesNotMatch(JSON.stringify(result), /private detail/);
});
