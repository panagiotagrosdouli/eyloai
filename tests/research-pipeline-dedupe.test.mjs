import test from 'node:test';
import assert from 'node:assert/strict';
import { dedupeCandidates, fetchWithRetry } from '../server/research/providers.mjs';

test('non-Latin titles are kept', () => {
  assert.equal(dedupeCandidates([{ title: 'Κλιματική προσαρμογή' }, { title: '气候适应' }]).length, 2);
});

test('the same title with different DOIs stays separate', () => {
  assert.equal(dedupeCandidates([{ title: 'Editorial', doi: '10.1234/a' }, { title: 'Editorial', doi: '10.1234/b' }]).length, 2);
});

test('DOI URL and bare DOI merge and keep every provider', () => {
  const [record, ...rest] = dedupeCandidates([
    { title: 'Graph networks', doi: 'https://doi.org/10.1234/X', provider: 'openalex' },
    { title: 'Graph Networks: a study', doi: '10.1234/x', provider: 'europe_pmc' },
    { title: 'Graph networks', doi: '', provider: 'arxiv' },
  ]);
  assert.equal(rest.length, 0);
  assert.deepEqual(record.providers, ['openalex', 'europe_pmc', 'arxiv']);
});

test('a client error is not retried', async () => {
  let attempts = 0;
  await assert.rejects(fetchWithRetry('https://example.test', {
    provider: 'p', fetcher: async () => { attempts += 1; return new Response('', { status: 400 }); },
  }), { status: 400 });
  assert.equal(attempts, 1);
});
