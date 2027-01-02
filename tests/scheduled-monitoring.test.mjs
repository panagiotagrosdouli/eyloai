import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import monitor from '../api/monitor.js';

const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));

function responseMock() {
  return {
    statusCode: 200, payload: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.payload = payload; return this; },
  };
}

test('Vercel schedules real server-side monitoring without an open browser', () => {
  assert.deepEqual(config.crons, [{ path: '/api/monitor', schedule: '0 8 * * *' }]);
});

test('scheduled monitor refuses unauthenticated invocations', async () => {
  const prev = process.env.CRON_SECRET;
  process.env.CRON_SECRET = 'private-test-secret';
  try {
    const response = responseMock();
    await monitor({ method: 'GET', headers: {} }, response);
    assert.equal(response.statusCode, 401);
    assert.equal(response.payload.error, 'Cron authorization required.');
  } finally {
    if (prev === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = prev;
  }
});

test('monitoring releases an in-run deduplication key after a failed database insert', () => {
  const source = readFileSync(new URL('../api/monitor.js', import.meta.url), 'utf8');
  assert.match(source, /keys\.forEach\(key => seen\.add\(key\)\);[\s\S]*?await supabase\('monitoring_discoveries'[\s\S]*?catch \(error\) \{[\s\S]*?keys\.forEach\(key => seen\.delete\(key\)\);\s*throw error;/);
});

test('monitoring reports partial failures instead of silently claiming full success', () => {
  const source = readFileSync(new URL('../api/monitor.js', import.meta.url), 'utf8');
  assert.match(source, /partial_failure: failed > 0/);
  assert.match(source, /console\.error\('Watchlist monitoring failed'/);
});

test('monitoring handles overlapping-worker database uniqueness conflicts', () => {
  const source = readFileSync(new URL('../api/monitor.js', import.meta.url), 'utf8');
  assert.match(source, /status: response\.status/);
  assert.match(source, /if \(error\?\.status === 409\) continue;/);
});

test('database migration enforces a unique source ID per account', () => {
  const sql = readFileSync(
    new URL('../supabase/migrations/20261017090000_monitoring_discovery_uniqueness.sql', import.meta.url), 'utf8',
  );
  assert.match(sql, /create unique index if not exists monitoring_discoveries_user_source_unique/);
  assert.match(sql, /on public\.monitoring_discoveries/);
  assert.match(sql, /user_id,/);
  assert.match(sql, /external_id/);
});

test('scheduler gets retryable HTTP status when any watchlist fails', () => {
  const source = readFileSync(new URL('../api/monitor.js', import.meta.url), 'utf8');
  assert.match(source, /response\.status\(failed > 0 \? 503 : 200\)\.json\(/);
  assert.match(source, /partial_failure: failed > 0/);
});

test('monitoring reports the specific failed watchlist and excludes inactive ones from checked', async () => {
  const previousFetch = globalThis.fetch;
  const oldSecret = process.env.CRON_SECRET;
  const oldKey = process.env.SUPABASE_SECRET_KEY;
  const oldUrl = process.env.VITE_SUPABASE_URL;
  process.env.CRON_SECRET = 'test-cron-secret';
  process.env.SUPABASE_SECRET_KEY = 'sb_secret_test_placeholder';
  process.env.VITE_SUPABASE_URL = 'https://monitor-test.supabase.co';
  globalThis.fetch = async (url) => {
    const address = String(url);
    if (address.includes('/rest/v1/watchlists?select=')) {
      return new Response(JSON.stringify([
        { id: 'watch-failed', user_id: 'user-1', data: { active: true, query: 'quantum computing' } },
        { id: 'watch-disabled', user_id: 'user-1', data: { active: false, query: 'inactive' } },
      ]), { status: 200 });
    }
    if (address.includes('/rest/v1/monitoring_discoveries?select=')) {
      return new Response('[]', { status: 200 });
    }
    if (address.includes('api.openalex.org/works')) {
      return new Response('{}', { status: 400 });
    }
    throw new Error('Unexpected monitoring request: ' + address);
  };
  try {
    const response = responseMock();
    await monitor({ method: 'GET', headers: { authorization: 'Bearer test-cron-secret' } }, response);
    assert.equal(response.statusCode, 503);
    assert.equal(response.payload.checked, 1);
    assert.equal(response.payload.skipped, 1);
    assert.equal(response.payload.failed, 1);
    assert.deepEqual(response.payload.failed_watchlist_ids, ['watch-failed']);
    assert.equal(response.payload.partial_failure, true);
  } finally {
    globalThis.fetch = previousFetch;
    if (oldSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = oldSecret;
    if (oldKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = oldKey;
    if (oldUrl === undefined) delete process.env.VITE_SUPABASE_URL;
    else process.env.VITE_SUPABASE_URL = oldUrl;
  }
});

test('monitoring retains failure state and clears consecutive failures after success', () => {
  const source = readFileSync(new URL('../api/monitor.js', import.meta.url), 'utf8');
  assert.match(source, /lastCheckStatus: 'failed'/);
  assert.match(source, /lastFailedAt: new Date\(\)\.toISOString\(\)/);
  assert.match(source, /consecutiveFailures: Number\(row\.data\?\.consecutiveFailures \|\| 0\) \+ 1/);
  assert.match(source, /lastCheckStatus: 'success'/);
  assert.match(source, /consecutiveFailures: 0/);
  assert.match(source, /Could not persist watchlist failure status/);
});

test('old disabled watchlists cannot starve 66 active watchlists over three bounded runs', async () => {
  const previousFetch = globalThis.fetch;
  const oldSecret = process.env.CRON_SECRET;
  const oldKey = process.env.SUPABASE_SECRET_KEY;
  const oldUrl = process.env.VITE_SUPABASE_URL;
  process.env.CRON_SECRET = 'unit-cron-secret';
  process.env.SUPABASE_SECRET_KEY = 'sb_secret_scheduler_unit_test';
  process.env.VITE_SUPABASE_URL = 'https://monitor-test.supabase.co';
  const database = [
    ...Array.from({ length: 40 }, (_, i) => ({
      id: 'disabled-' + i, user_id: 'test-account', updated_date: i + 1,
      data: { active: false, query: 'disabled must not run' },
    })),
    ...Array.from({ length: 66 }, (_, i) => ({
      id: 'active-' + i, user_id: 'test-account', updated_date: i + 41,
      data: { ...(i === 0 ? {} : { active: true }), query: i === 1 ? '   ' : 'paper topic ' + i },
    })),
  ];
  let updatedClock = 1000;
  let eligibleListingCalls = 0;
  globalThis.fetch = async (url, options = {}) => {
    const target = new URL(String(url));
    if (target.pathname === '/rest/v1/watchlists' && (!options.method || options.method === 'GET')) {
      const or = target.searchParams.get('or');
      assert.equal(or, '(data->>active.is.null,data->>active.neq.false)');
      assert.equal(target.searchParams.get('order'), 'updated_date.asc,id.asc');
      assert.equal(target.searchParams.get('limit'), '30');
      eligibleListingCalls++;
      const available = database.filter(row => row.data.active !== false)
        .sort((a, b) => a.updated_date - b.updated_date || a.id.localeCompare(b.id))
        .slice(0, Number(target.searchParams.get('limit')));
      return new Response(JSON.stringify(available), { status: 200 });
    }
    if (target.pathname === '/rest/v1/monitoring_discoveries' && (!options.method || options.method === 'GET')) {
      return new Response('[]', { status: 200 });
    }
    if (target.pathname === '/rest/v1/watchlists' && options.method === 'PATCH') {
      const match = target.searchParams.get('id');
      const row = database.find(x => x.id === match?.replace(/^eq\./, ''));
      assert.ok(row, 'update must target an existing watchlist');
      row.data = JSON.parse(options.body).data;
      row.updated_date = ++updatedClock; // model the set_updated_date trigger
      return new Response(null, { status: 204 });
    }
    if (target.hostname === 'api.openalex.org') {
      // OpenAlex replies with application/json, not Node Response's
      // default text/plain. Keep source content-type checks strict.
      return new Response(JSON.stringify({ results: [] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    throw Error('Unexpected monitoring test request: ' + String(url));
  };
  try {
    const runs = [];
    for (let i = 0; i < 3; i++) {
      const res = responseMock();
      await monitor({ method: 'GET', headers: { authorization: 'Bearer unit-cron-secret' } }, res);
      assert.equal(res.statusCode, 200, 'one monitoring run must finish without provider errors');
      assert.equal(res.payload.checked, 30);
      assert.equal(res.payload.failed, 0);
      assert.equal(res.payload.skipped, 0);
      runs.push(res.payload);
    }
    assert.equal(eligibleListingCalls, 3);
    assert.equal(database.filter(row => row.id.startsWith('active-')
      && (row.data.lastCheckStatus === 'success' || row.data.lastCheckStatus === 'invalid_query')).length, 66);
    assert.equal(database.find(row => row.id === 'active-0').data.lastCheckStatus, 'success', 'legacy active row is included');
    assert.equal(database.find(row => row.id === 'active-1').data.lastCheckStatus, 'invalid_query');
    assert.ok(runs.some(x => x.invalid_queries === 1));
    assert.equal(database.filter(row => row.id.startsWith('disabled-') && row.data.lastCheckedAt).length, 0);
  } finally {
    globalThis.fetch = previousFetch;
    if (oldSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = oldSecret;
    if (oldKey === undefined) delete process.env.SUPABASE_SECRET_KEY;
    else process.env.SUPABASE_SECRET_KEY = oldKey;
    if (oldUrl === undefined) delete process.env.VITE_SUPABASE_URL;
    else process.env.VITE_SUPABASE_URL = oldUrl;
  }
});

test('an empty 201 reply to a discovery insert counts as success', async () => {
  const previousFetch = globalThis.fetch;
  const values = { CRON_SECRET: 'test-cron-secret', SUPABASE_SECRET_KEY: 'sb_secret_test_placeholder', VITE_SUPABASE_URL: 'https://monitor-test.supabase.co' };
  const names = [...Object.keys(values), 'SUPABASE_URL'];
  const previous = Object.fromEntries(names.map(name => [name, process.env[name]]));
  Object.assign(process.env, values);
  delete process.env.SUPABASE_URL;
  const inserted = [];
  const patches = [];
  globalThis.fetch = async (url, options = {}) => {
    const address = String(url);
    if (address.includes('api.openalex.org/works')) {
      return Response.json({ results: [1, 2].map(id => ({ id: `https://openalex.org/W${id}`, title: `Paper ${id}` })) });
    }
    if (address.includes('/rest/v1/watchlists?select=')) {
      return Response.json([{ id: 'watch-1', user_id: 'user-1', data: { active: true, query: 'robotics' } }]);
    }
    if (options.method === 'POST' && address.endsWith('/rest/v1/monitoring_discoveries')) {
      inserted.push(JSON.parse(options.body));
      return new Response('', { status: 201 });
    }
    if (options.method === 'PATCH') {
      patches.push(JSON.parse(options.body));
      return new Response(null, { status: 204 });
    }
    return Response.json([]);
  };
  try {
    const response = responseMock();
    await monitor({ method: 'GET', headers: { authorization: 'Bearer test-cron-secret' } }, response);
    assert.equal(response.statusCode, 200);
    assert.equal(response.payload.failed, 0);
    assert.equal(response.payload.inserted, 2);
    assert.equal(inserted.length, 2);
    assert.equal(patches.at(-1).data.lastCheckStatus, 'success');
  } finally {
    globalThis.fetch = previousFetch;
    for (const name of names) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
  }
});
