import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import monitor from '../api/monitor.js';

const oldFetch = globalThis.fetch;
const oldCronSecret = process.env.CRON_SECRET;
const oldSupabaseKey = process.env.SUPABASE_SECRET_KEY;
const oldSupabaseUrl = process.env.VITE_SUPABASE_URL;

afterEach(() => {
  globalThis.fetch = oldFetch;
  if (oldCronSecret === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = oldCronSecret;
  if (oldSupabaseKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
  else process.env.SUPABASE_SECRET_KEY = oldSupabaseKey;
  if (oldSupabaseUrl === undefined) delete process.env.VITE_SUPABASE_URL;
  else process.env.VITE_SUPABASE_URL = oldSupabaseUrl;
});

function mockResponse() {
  return {
    statusCode: 200, data: null,
    status(code) { this.statusCode = code; return this; },
    json(value) { this.data = value; return this; },
  };
}
function sourceResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status, headers: { 'content-type': 'application/json' },
  });
}
function mockDatabase(providerPayload, { type = 'topic', crossref, known = [] } = {}) {
  process.env.CRON_SECRET = 'monitor-test-cron';
  process.env.SUPABASE_SECRET_KEY = 'sb_secret_disposable_test_only';
  process.env.VITE_SUPABASE_URL = 'https://monitor-test.supabase.co';
  const records = [{
    id: 'watchlist-1', user_id: 'test-user',
    data: { query: 'biomedical research', active: true, type },
  }];
  const result = { providerCalls: 0, discoveryWrites: 0, writes: [], discoveries: [], crossrefUrls: [] };
  globalThis.fetch = async (url, options = {}) => {
    const target = new URL(String(url));
    if (target.hostname === 'api.openalex.org' || target.hostname === 'api.grants.gov') {
      result.providerCalls++;
      return typeof providerPayload === 'function' ? providerPayload() : sourceResponse(providerPayload);
    }
    if (crossref && target.hostname === 'api.crossref.org') {
      result.crossrefUrls.push(target);
      return crossref();
    }
    if (target.pathname.endsWith('/watchlists') && options.method === 'PATCH') {
      result.writes.push(JSON.parse(options.body).data);
      return new Response(null, { status: 204 });
    }
    if (target.pathname.endsWith('/watchlists')) {
      return sourceResponse(records);
    }
    if (target.pathname.endsWith('/monitoring_discoveries') && options.method === 'POST') {
      result.discoveryWrites++;
      result.discoveries.push(JSON.parse(options.body).data);
      // PostgREST confirms a minimal insert with 201 and no body.
      return new Response(null, { status: 201 });
    }
    if (target.pathname.endsWith('/monitoring_discoveries')) {
      return sourceResponse(known);
    }
    throw Error('Unexpected request in monitor provider failure test: ' + String(url));
  };
  return result;
}
async function run() {
  const reply = mockResponse();
  await monitor({ method: 'GET', headers: { authorization: 'Bearer monitor-test-cron' } }, reply);
  return reply;
}

test('invalid OpenAlex 200 JSON fails the run rather than recording zero matches', async () => {
  const db = mockDatabase({ meta: { count: 10 }, error: 'data truncated' });
  const reply = await run();
  assert.equal(reply.statusCode, 503);
  assert.equal(reply.data.checked, 1);
  assert.equal(reply.data.failed, 1);
  assert.equal(reply.data.partial_failure, true);
  assert.deepEqual(reply.data.failed_watchlist_ids, ['watchlist-1']);
  assert.equal(db.providerCalls, 1);
  assert.equal(db.discoveryWrites, 0);
  assert.equal(db.writes.length, 1);
  assert.equal(db.writes[0].lastCheckStatus, 'failed');
  assert.equal(db.writes[0].lastCheckedAt, undefined, 'never record source errors as success');
});

test('invalid Grants.gov success JSON fails the funding watchlist', async () => {
  const db = mockDatabase({ errorcode: 0, data: { oppHits: null } }, { type: 'funding program' });
  const reply = await run();
  assert.equal(reply.statusCode, 503);
  assert.equal(reply.data.failed, 1);
  assert.equal(db.providerCalls, 1);
  assert.equal(db.discoveryWrites, 0);
  assert.equal(db.writes[0].lastCheckStatus, 'failed');
});

test('oversized OpenAlex body returns retryable 503 with zero discoveries', async () => {
  const db = mockDatabase(() => new Response('{"results":[]}', {
    headers: { 'content-type': 'application/json', 'content-length': '99999999' },
  }));
  const reply = await run();
  assert.equal(reply.statusCode, 503);
  assert.equal(reply.data.partial_failure, true);
  assert.equal(db.discoveryWrites, 0);
  assert.equal(db.writes[0].lastCheckStatus, 'failed');
});

test('legitimate empty source results remain a successful monitored check', async () => {
  const db = mockDatabase({ results: [] });
  const reply = await run();
  assert.equal(reply.statusCode, 200);
  assert.equal(reply.data.failed, 0);
  assert.equal(reply.data.checked, 1);
  assert.equal(db.discoveryWrites, 0);
  assert.equal(db.writes[0].lastCheckStatus, 'success');
  assert.equal(db.writes[0].lastResultCount, 0);
});

test('safe OpenAlex abstract decoding is used when inserting a new discovery', async () => {
  const db = mockDatabase({
    results: [{
      id: 'https://openalex.org/WTEST',
      title: 'Research sample',
      doi: 'https://doi.org/10.1234/test',
      abstract_inverted_index: { valid: [0], summary: [1], malicious: [999999999] },
    }],
  });
  const reply = await run();
  assert.equal(reply.statusCode, 200);
  assert.equal(reply.data.inserted, 1);
  assert.equal(db.discoveryWrites, 1);
  assert.equal(db.writes[0].lastCheckStatus, 'success');
});


test('OpenAlex 429 is recorded as a failed check with no immediate retry or discovery write', async () => {
  const db = mockDatabase(() => sourceResponse({ error: 'rate limited' }, 429));
  const reply = await run();
  assert.equal(reply.statusCode, 503);
  assert.equal(reply.data.failed, 1);
  assert.equal(db.providerCalls, 1);
  assert.equal(db.discoveryWrites, 0);
  assert.equal(db.writes[0].lastCheckStatus, 'failed');
  assert.equal(db.writes[0].lastCheckedAt, undefined);
});

const crossrefWork = {
  DOI: '10.1234/ABC', title: ['Fallback <i>paper</i>'], abstract: '<jats:p>Evidence.</jats:p>',
  published: { 'date-parts': [[new Date().getUTCFullYear(), 12, 3]] }, 'container-title': ['Journal'],
};

test('a refused OpenAlex check uses recent Crossref records', async () => {
  const db = mockDatabase(() => sourceResponse({ error: 'rate limited' }, 429), {
    crossref: () => sourceResponse({ message: { items: [
      { ...crossrefWork, DOI: '10.1234/board', title: ['Editorial Board'] },
      { DOI: '10.1234/old', title: ['Registered late'], published: { 'date-parts': [[2016]] } }, crossrefWork,
    ] } }),
  });
  const reply = await run();
  assert.equal(reply.statusCode, 200);
  assert.equal(reply.data.failed, 0);
  assert.equal(db.writes[0].lastCheckStatus, 'success');
  assert.match(db.crossrefUrls[0].searchParams.get('filter'), /^from-created-date:\d{4}-\d\d-\d\d,type:journal-article$/);
  assert.equal(db.discoveries.length, 1);
  const [record] = db.discoveries;
  assert.equal(record.external_id, 'https://doi.org/10.1234/abc');
  assert.equal(record.title, 'Fallback paper');
  assert.equal(record.summary, 'Evidence.');
  assert.equal(record.published_at, `${new Date().getUTCFullYear()}-12-03`);
  assert.equal(record.source, 'Journal');
});

test('a paper already found through OpenAlex is not repeated by the fallback', async () => {
  const db = mockDatabase(() => sourceResponse({}, 503), {
    crossref: () => sourceResponse({ message: { items: [crossrefWork] } }),
    known: [{ user_id: 'test-user', data: { external_id: 'https://openalex.org/W1', source_url: 'https://doi.org/10.1234/abc' } }],
  });
  const reply = await run();
  assert.equal(reply.statusCode, 200);
  assert.equal(db.discoveryWrites, 0);
});

test('the check still fails when both paper sources fail', async () => {
  const db = mockDatabase(() => sourceResponse({}, 429), { crossref: () => sourceResponse({}, 429) });
  const reply = await run();
  assert.equal(reply.statusCode, 503);
  assert.equal(db.discoveryWrites, 0);
  assert.equal(db.writes[0].lastCheckStatus, 'failed');
});

test('an unusable OpenAlex success response also uses Crossref', async () => {
  for (const payload of [{ error: 'maintenance' }, { results: [{ id: null }] }]) {
    const db = mockDatabase(() => sourceResponse(payload), {
      crossref: () => sourceResponse({ message: { items: [crossrefWork] } }),
    });
    const reply = await run();
    assert.equal(reply.statusCode, 200);
    assert.equal(db.discoveryWrites, 1);
    assert.equal(db.writes[0].lastCheckStatus, 'success');
  }
});

test('a failed check logs why without upstream text', async t => {
  const logged = t.mock.method(console, 'error', () => {});
  mockDatabase(() => sourceResponse({ error: 'secret upstream text' }), { crossref: () => sourceResponse({}, 500) });
  await run();
  const details = logged.mock.calls.find(call => call.arguments[0] === 'Watchlist monitoring failed').arguments[1];
  assert.equal(details.reason, 'MONITOR_INVALID_RESULT_STRUCTURE');
  assert.doesNotMatch(JSON.stringify(logged.mock.calls.map(call => call.arguments)), /secret upstream text/);
});

test('paper checks ask OpenAlex for relevant works with real recent dates', async () => {
  mockDatabase(() => sourceResponse({ results: [] }));
  const mocked = globalThis.fetch;
  let query;
  globalThis.fetch = (url, options) => {
    if (String(url).includes('api.openalex.org')) query = new URL(url).searchParams;
    return mocked(url, options);
  };
  await run();
  assert.equal(query.get('sort'), 'relevance_score:desc');
  const [, from, to] = query.get('filter').match(/^from_publication_date:([\d-]{10}),to_publication_date:([\d-]{10})$/);
  assert.equal(Date.parse(to) - Date.parse(from), 30 * 86_400_000);
  assert.ok(Date.parse(to) <= Date.now());
});
