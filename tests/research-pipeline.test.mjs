import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchWithRetry, dedupeCandidates, retrieveResearch } from '../server/research/providers.mjs';
import { scoreResearchCandidates } from '../server/research/score.mjs';

function response({ ok = true, status = 200, json = {}, text = '' } = {}) {
  return { ok, status, json: async () => json, text: async () => text };
}

test('retries HTTP 429 and succeeds without converting the result to empty', async () => {
  let calls = 0;
  const result = await fetchWithRetry('https://example.test', {
    provider: 'test',
    fetcher: async () => {
      calls += 1;
      return calls === 1 ? response({ ok: false, status: 429 }) : response({ json: { ok: true } });
    },
  });
  assert.equal(calls, 2);
  assert.equal((await result.json()).ok, true);
});

test('deduplicates by normalized title prefix', () => {
  const values = dedupeCandidates([{ title: 'Federated Learning: Privacy' }, { title: 'Federated learning privacy!' }, { title: 'Different evidence' }]);
  assert.equal(values.length, 2);
});

test('falls back from empty interpretations to the raw query', async () => {
  const fetcher = async url => {
    const isRaw = decodeURIComponent(url).replace(/\+/g, ' ').includes('raw query');
    if (url.includes('api.openalex.org/works')) return response({ json: { results: isRaw ? [{ title: 'Recovered paper', publication_year: 2025, cited_by_count: 2, relevance_score: 1, id: 'https://openalex.org/W1', authorships: [] }] : [] } });
    if (url.includes('export.arxiv.org')) return response({ text: '<feed></feed>' });
    return response({ json: { resultList: { result: [] } } });
  };
  const result = await retrieveResearch({ query: 'raw query', interpretations: ['unmatched interpretation'], fetcher });
  assert.equal(result.records[0].title, 'Recovered paper');
  assert.ok(result.queriesUsed.includes('raw query'));
});

test('keeps three candidates when deterministic scoring rejects everything', async () => {
  const candidates = [0, 1, 2, 3].map(index => ({ title: 'Paper ' + index, abstract: '', year: 2020, citationCount: 0, relevanceScore: 0 }));
  const result = await scoreResearchCandidates(candidates, { key_terms: ['quantum'] }, { fetcher: async () => response({ ok: false, status: 500, json: {} }) });
  assert.equal(result.scored.filter(item => item.kept).length >= 3, true);
});

test('arXiv entries keep their title, abstract, year and authors', async () => {
  const feed = `<feed><title>query</title><entry>
    <id>http://arxiv.org/abs/2611.00001v1</id><title>Tide &amp; surge
    models</title><published>2026-11-02T00:00:00Z</published>
    <summary xml:space="preserve">Coastal evidence.</summary>
    <author><name>Ada Lee</name></author></entry></feed>`;
  const fetcher = async url => url.includes('export.arxiv.org')
    ? response({ text: feed })
    : response({ json: { results: [], resultList: { result: [] } } });
  const { records } = await retrieveResearch({ query: 'coastal', fetcher });
  assert.equal(records.length, 1);
  assert.equal(records[0].title, 'Tide & surge models');
  assert.equal(records[0].abstract, 'Coastal evidence.');
  assert.equal(records[0].year, 2026);
  assert.equal(records[0].url, 'http://arxiv.org/abs/2611.00001v1');
  assert.deepEqual(records[0].authors, ['Ada Lee']);
});

test('author and institution lookups never ask OpenAlex for a relevance sort', async () => {
  const work = {
    id: 'https://openalex.org/W1', title: 'Paper', publication_year: 2025,
    authorships: [{ author: { id: 'https://openalex.org/A1', display_name: 'Ada' }, institutions: [{ id: 'https://openalex.org/I1' }] }],
  };
  const fetcher = async url => {
    const { hostname, pathname, searchParams } = new URL(url);
    if (hostname !== 'api.openalex.org') return response({ json: { resultList: { result: [] } }, text: '<feed></feed>' });
    // The real API answers 4xx to a relevance sort without a search term.
    if (searchParams.get('sort') && !searchParams.get('search')) return response({ ok: false, status: 400 });
    if (pathname === '/works') return response({ json: { results: [work] } });
    return response({ json: { results: [pathname === '/authors'
      ? { id: 'https://openalex.org/A1', display_name: 'Ada' }
      : { id: 'https://openalex.org/I1', display_name: 'Lab' }] } });
  };
  const result = await retrieveResearch({ query: 'q', fetcher });
  assert.deepEqual(result.researchers.map(item => item.name), ['Ada']);
  assert.deepEqual(result.institutions.map(item => item.name), ['Lab']);
  assert.deepEqual(result.warnings, []);
});
