import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/opportunities.js';

test('EU funding search withholds invalid and duplicate identities and distinguishes partial failure', async () => {
  const previous = { fetch: globalThis.fetch, url: process.env.VITE_SUPABASE_URL, key: process.env.VITE_SUPABASE_ANON_KEY };
  process.env.VITE_SUPABASE_URL = 'https://eylo-test.supabase.co';
  process.env.VITE_SUPABASE_ANON_KEY = 'sb_publishable_disposable_test';
  const record = metadata => ({ metadata });
  let results = [
    record({ identifier: 'HORIZON-VALID-2026', title: 'Valid call' }),
    record({ title: 'Unidentified call', webLink: 'https://example.org/call' }),
    record({ id: 'unsafe', title: 'Unsafe', webLink: 'https://ec.europa.eu.evil.example/call' }),
    record({ identifier: 'HORIZON-DUP', title: 'First' }),
    record({ identifier: 'HORIZON-DUP', title: 'Second' }),
  ];
  try {
    globalThis.fetch = async url => {
      const target = String(url);
      if (target.endsWith('/auth/v1/user')) return { ok: true };
      if (target === 'https://api.grants.gov/v1/api/search2') return { ok: true, json: async () => ({ errorcode: 0, data: { oppHits: [] } }) };
      if (target.includes('api.tech.ec.europa.eu/search-api/prod/rest/search')) return { ok: true, json: async () => ({ results }) };
      throw new Error('Unexpected request');
    };
    const search = async () => {
      const response = { setHeader() {}, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
      await handler({ method: 'GET', headers: { authorization: 'Bearer fixture' }, query: { q: 'research' } }, response);
      return response;
    };
    let response = await search();
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.partial_results, true);
    assert.deepEqual(response.body.items.map(item => item.id), ['eu:HORIZON-VALID-2026']);
    results = [record({ title: 'No stable identifier' })];
    response = await search();
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.partial_results, true);
    assert.deepEqual(response.body.items, []);
    assert.equal(response.body.source.includes('EU Funding'), false);
  } finally {
    globalThis.fetch = previous.fetch;
    if (previous.url === undefined) delete process.env.VITE_SUPABASE_URL; else process.env.VITE_SUPABASE_URL = previous.url;
    if (previous.key === undefined) delete process.env.VITE_SUPABASE_ANON_KEY; else process.env.VITE_SUPABASE_ANON_KEY = previous.key;
  }
});
