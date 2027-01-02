import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import handler from '../api/discovery.js';
import { fetchConnectedPapers } from '../src/lib/eyra-api.js';

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

const reply = () => ({ statusCode: 200, headers: {}, setHeader(key, value) { this.headers[key] = value; }, status(code) { this.statusCode = code; return this; }, json(value) { this.body = value; return this; }, send(value) { this.body = value; return this; }, end() { return this; } });
const ask = async query => { const response = reply(); await handler({ method: 'GET', headers: {}, query: { provider: 'openalex_works', ...query } }, response); return response; };

test('the gateway follows citations in both directions', async () => {
  const requested = [];
  globalThis.fetch = async url => { requested.push(new URL(String(url))); return new Response(JSON.stringify({ meta: { count: 0 }, results: [] }), { headers: { 'content-type': 'application/json' } }); };
  for (const [query, filter] of [
    [{ work: 'W101', link: 'references' }, 'cited_by:W101'],
    [{ work: 'W102', link: 'cited_by' }, 'cites:W102'],
    [{ work: 'W103', link: 'related' }, 'related_to:W103'],
    [{ work: '10.1234/Example', link: 'self' }, 'doi:10.1234/example'],
  ]) {
    assert.equal((await ask(query)).statusCode, 200);
    const url = requested.at(-1);
    assert.equal(url.origin + url.pathname, 'https://api.openalex.org/works');
    assert.equal(url.searchParams.get('filter'), filter);
    assert.equal(url.searchParams.has('search'), false);
  }
});

test('the gateway refuses anything that could alter the provider filter', async () => {
  globalThis.fetch = async () => { throw new Error('No upstream request is allowed.'); };
  for (const query of [
    { work: 'W1,author.id:A1', link: 'references' }, { work: 'W1' }, { link: 'cited_by' }, { work: 'W1', link: 'constructor' },
    { work: '10.1234/a,is_oa:true', link: 'self' }, { work: '10.1234/a|10.1/b', link: 'self' }, { work: ['W1'], link: 'related' },
    { work: 'W1', link: 'related', provider: 'crossref' },
  ]) assert.equal((await ask(query)).statusCode, 400, JSON.stringify(query));
});

const work = (id, title) => ({ id: `https://openalex.org/${id}`, title, type: 'article', publication_year: 2020, cited_by_count: 3, authorships: [{ author: { id: 'https://openalex.org/A1', display_name: 'Jane Smith' } }] });

test('a saved DOI is resolved once, then its citing papers are listed', async () => {
  const seen = [];
  globalThis.fetch = async url => {
    const query = new URL(String(url), 'https://local.test').searchParams;
    seen.push([query.get('work'), query.get('link')]);
    const results = query.get('link') === 'self' ? [work('W9', 'Seed')] : [work('W10', 'Citing paper'), { id: 'https://openalex.org/W11', title: 'No author', type: 'article' }];
    return new Response(JSON.stringify({ meta: { count: 45 }, results }), { headers: { 'content-type': 'application/json' } });
  };
  const result = await fetchConnectedPapers({ doi: '10.1234/seed' }, 'cited_by');
  assert.deepEqual(seen, [['10.1234/seed', 'self'], ['W9', 'cited_by']]);
  assert.deepEqual([result.work, result.total, result.hasMore, result.papers.map(item => item.title)], ['W9', 45, true, ['Citing paper']]);
  await assert.rejects(fetchConnectedPapers({ title: 'No identifier' }, 'related'), /no DOI or OpenAlex identifier/);
});
