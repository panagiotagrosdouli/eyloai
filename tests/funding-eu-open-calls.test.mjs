import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/opportunities.js';
import { fundingDaysUntil } from '../src/lib/funding-deadline.mjs';

test('EU deadlines without a colon in the offset are read', () => {
  assert.equal(fundingDaysUntil('2027-01-05T17:00:00.000+0000', Date.parse('2027-01-02T09:00:00Z')), 3);
});

test('only EU calls that can still be applied to are returned, open ones first', async () => {
  const saved = { fetch: globalThis.fetch, url: process.env.VITE_SUPABASE_URL, key: process.env.VITE_SUPABASE_ANON_KEY };
  process.env.VITE_SUPABASE_URL = 'https://eylo-test.supabase.co';
  process.env.VITE_SUPABASE_ANON_KEY = 'sb_publishable_disposable_test';
  let requested;
  const call = (identifier, status, deadlineDate) => ({ metadata: { identifier: [identifier], title: [identifier], status: [status], deadlineDate } });
  globalThis.fetch = async (input, options) => {
    const url = String(input);
    if (url.endsWith('/auth/v1/user')) return { ok: true };
    if (url.includes('grants.gov')) return Response.json({ errorcode: 0, data: { oppHits: [] } });
    requested = JSON.parse(await options.body.get('query').text());
    return Response.json({ results: [
      call('OLD-2024', '31094501', ['2024-03-19T17:00:00.000+0000']),
      call('SOON-2099', '31094501', ['2099-05-01T17:00:00.000+0000']),
      call('OPEN-2099', '31094502', ['2020-01-01T17:00:00.000+0000', '2099-02-01T00:00:00.000+0000']),
    ] });
  };
  const response = { setHeader() {}, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
  try {
    await handler({ method: 'GET', headers: { authorization: 'Bearer test' }, query: { q: 'robotics' } }, response);
    assert.deepEqual(response.body.items.map(item => [item.source_id, item.status]), [['OPEN-2099', 'Open'], ['SOON-2099', 'Forthcoming']]);
    assert.match(response.body.items[0].deadline, /^2099-02-01$/);
    assert.equal(response.body.partial_results, false);
    assert.ok(requested.bool.must[1].terms.status.includes('31094502'));
  } finally {
    globalThis.fetch = saved.fetch;
    for (const [name, value] of [['VITE_SUPABASE_URL', saved.url], ['VITE_SUPABASE_ANON_KEY', saved.key]]) if (value === undefined) delete process.env[name]; else process.env[name] = value;
  }
});
