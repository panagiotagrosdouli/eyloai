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
