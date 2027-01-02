import test from 'node:test';
import assert from 'node:assert/strict';

import handler from '../server/general-jobs.js';

function createResponse() {
  return {
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
    end() { this.ended = true; return this; },
  };
}

test('general listings remove HTML and encoded markup from descriptions', async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    if (String(url).includes('raw.githubusercontent.com')) return {
      ok: true,
      text: async () => JSON.stringify({
          source: 'Remotive',
          retrieved_at: '2026-11-07T00:00:00.000Z',
          items: [{
            id: 'remotive-789',
            title: 'Global researcher',
            organization: 'Remote Lab',
            country: 'Worldwide',
            description: 'Global data work.',
            source_url: 'https://remotive.com/remote-jobs/research/789',
          }],
      }),
    };
    return {
      ok: true,
      json: async () => ({
        data: [{
          id: 123,
          title: 'Research analyst',
          company_name: 'Example employer',
          location: 'Remote',
          url: 'https://www.arbeitnow.com/jobs/example/role-123',
          description: '&lt;p&gt;Build careful models &amp; reports&lt;/p&gt;&lt;script&gt;alert(1)&lt;/script&gt;',
        }],
      }),
    };
  };
  const response = createResponse();

  try {
    await handler({ method: 'GET', headers: {}, query: {} }, response);
    assert.equal(response.statusCode, 200);
    assert.ok(response.body.items.length > 0);
    assert.equal(response.body.items[0].description, 'Build careful models & reports');
    assert.equal(response.body.items[0].source, 'Arbeitnow Europe');
    const remote = response.body.items.find(item => item.source === 'Remotive');
    assert.equal(remote.title, 'Global researcher');
    assert.equal(response.body.remotive_provider_delay_hours, 24);
    assert.equal(response.body.remotive_attribution_url, 'https://remotive.com/remote-jobs/api');
    assert.equal(response.body.remotive_snapshot_is_stale, true);
    assert.ok(response.body.remotive_snapshot_age_hours > 48);
    assert.equal(remote.snapshot_is_stale, true);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('general listings disclose a provider failure while serving the available feed', async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    if (String(url).includes('arbeitnow.co.uk')) throw new Error('temporary outage');
    if (String(url).includes('raw.githubusercontent.com')) {
      return { ok: true, text: async () => JSON.stringify({ source: 'Remotive', retrieved_at: '2026-11-07T00:00:00.000Z', items: [] }) };
    }
    return {
      ok: true,
      json: async () => ({
        data: [{
          id: 456,
          title: 'Data scientist',
          company_name: 'Example employer',
          location: 'Berlin',
          url: 'https://www.arbeitnow.com/jobs/example/data-scientist-456',
          description: 'Analyze trustworthy data.',
        }],
      }),
    };
  };
  const response = createResponse();

  try {
    await handler({ method: 'GET', headers: { origin: 'https://panagiotagrosdouli.github.io' }, query: {} }, response);
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.items.length, 1);
    assert.deepEqual(response.body.failed_sources, ['Arbeitnow UK', 'Remotive', 'University of Nottingham', 'University of Southampton', 'University of Leeds']);
    assert.equal(response.headers['Access-Control-Allow-Origin'], 'https://panagiotagrosdouli.github.io');
    assert.match(response.headers['Cache-Control'], /s-maxage/);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('general listings return an error when every provider fails', async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('temporary outage'); };
  const response = createResponse();

  try {
    await handler({ method: 'GET', headers: {}, query: {} }, response);
    assert.equal(response.statusCode, 502);
    assert.deepEqual(response.body.failed_sources, ['Arbeitnow Europe', 'Arbeitnow UK', 'Remotive', 'University of Nottingham', 'University of Southampton', 'University of Leeds']);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('explicit USA-only location remains USA-only even in an Europe feed', async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async url => String(url).includes('raw.githubusercontent.com')
    ? { ok: false, status: 503 }
    : String(url).includes('arbeitnow.co.uk')
      ? { ok: false, status: 503 }
      : { ok: true, json: async () => ({ data: [{
        id: 'us-restricted', title: 'Remote analyst', company_name: 'Example', location: 'USA', remote: true,
        url: 'https://www.arbeitnow.com/jobs/example/us-restricted', description: 'Research role.',
      }] }) };
  try {
    const response = createResponse();
    await handler({ method: 'GET', headers: {}, query: {} }, response);
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.body.items[0].eligible_regions, ['usa']);
    assert.equal(response.body.items[0].location_scope, 'restricted');
  } finally { globalThis.fetch = previousFetch; }
});

test('malformed Arbeitnow payloads are reported as failed sources while Remotive survives', async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async url => String(url).includes('raw.githubusercontent.com')
    ? { ok: true, text: async () => JSON.stringify({ source: 'Remotive', retrieved_at: '2026-11-15T12:00:00Z', items: [{ id: 'remote-1', title: 'Scientist', source_url: 'https://remotive.com/remote-jobs/science/1', published_at: '2026-11-14' }] }) }
    : { ok: true, json: async () => ({ error: 'feed format changed' }) };
  try {
    const response = createResponse();
    await handler({ method: 'GET', headers: {}, query: {} }, response);
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.body.failed_sources, ['Arbeitnow Europe', 'Arbeitnow UK', 'University of Nottingham', 'University of Southampton', 'University of Leeds']);
    assert.equal(response.body.items[0].published_at, '2026-11-14');
  } finally { globalThis.fetch = previousFetch; }
});

test('Arbeitnow filters expired listings and isolates malformed records without losing valid jobs', async () => {
  const previousFetch = globalThis.fetch;
  const expired = new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10);
  const upcoming = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  const posting = (id, fields = {}) => ({
    id, title: 'Research role ' + id, location: 'Europe',
    url: 'https://www.arbeitnow.com/jobs/example/' + id, ...fields,
  });
  globalThis.fetch = async url => String(url).includes('raw.githubusercontent.com') || String(url).includes('arbeitnow.co.uk')
    ? { ok: false, status: 503 }
    : { ok: true, json: async () => ({ data: [
      null,
      posting('expired', { deadline: expired }),
      posting('future', { application_deadline: upcoming, created_at: 1700000000 }),
      posting('invalid-date', { created_at: Number.MAX_VALUE, deadline: 'not a date' }),
      posting('unknown-date', { created_at: { unexpected: true } }),
      posting('unsafe-url', { url: 'https://name:password@www.arbeitnow.com/jobs/example/unsafe' }),
      posting('unsafe-port', { url: 'https://www.arbeitnow.com:8443/jobs/example/unsafe' }),
    ] }) };
  try {
    const response = createResponse();
    await handler({ method: 'GET', headers: {}, query: {} }, response);
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.body.items.map(item => item.id), [
      'arbeitnow-europe-future', 'arbeitnow-europe-invalid-date', 'arbeitnow-europe-unknown-date',
    ]);
    assert.equal(response.body.items[0].deadline, upcoming);
    assert.equal(response.body.items[0].published_at, '2023-11-14T22:13:20.000Z');
    assert.equal(response.body.items[1].published_at, '');
    assert.equal(response.body.items[1].deadline, '');
    assert.equal(response.body.items[2].published_at, '');
    assert.deepEqual(response.body.failed_sources, ['Arbeitnow UK', 'Remotive', 'University of Nottingham', 'University of Southampton', 'University of Leeds']);
  } finally { globalThis.fetch = previousFetch; }
});
