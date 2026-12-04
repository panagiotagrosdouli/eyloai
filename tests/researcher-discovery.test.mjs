import test from 'node:test';
import assert from 'node:assert/strict';

import { searchResearcherCandidates } from '../src/lib/researcher-discovery.mjs';

const person = (id, name) => ({ id: `https://openalex.org/${id}`, name, data_source: 'OpenAlex publication authorship' });

test('topic discovery uses one publication-backed request per unique topic and deduplicates researchers', async () => {
  const calls = [];
  let activeRequests = 0;
  let maxConcurrentRequests = 0;
  const { results, hasMore, partial } = await searchResearcherCandidates(
    ['climate adaptation', 'robotics', 'climate adaptation'],
    {
      page: 2,
      country: 'GR',
      perQuery: 18,
      searchPeople: async (topic, limit, options) => {
        activeRequests += 1;
        maxConcurrentRequests = Math.max(maxConcurrentRequests, activeRequests);
        calls.push({ topic, limit, options });
        await new Promise(resolve => setTimeout(resolve, 2));
        const people = topic === 'robotics'
          ? [person('A2', 'Researcher B')]
          : [person('A1', 'Researcher A'), person('A2', 'Researcher B')];
        Object.defineProperty(people, 'hasMore', { value: topic === 'climate adaptation', enumerable: false });
        activeRequests -= 1;
        return people;
      },
    },
  );

  assert.equal(calls.length, 2);
  assert.equal(maxConcurrentRequests, 1);
  assert.deepEqual(calls.map(call => call.topic), ['climate adaptation', 'robotics']);
  assert.ok(calls.every(call => call.limit === 18 && call.options.page === 2 && call.options.country === 'GR'));
  assert.deepEqual(results.map(researcher => researcher.id), ['https://openalex.org/A1', 'https://openalex.org/A2']);
  assert.equal(hasMore, true);
  assert.equal(partial, false);
});

test('topic discovery preserves successful topic results when another source request fails', async () => {
  const { results, hasMore, partial } = await searchResearcherCandidates(['climate adaptation', 'robotics'], {
    searchPeople: async topic => {
      if (topic === 'robotics') throw new Error('Provider unavailable');
      return [person('A1', 'Researcher A')];
    },
  });
  assert.deepEqual(results.map(researcher => researcher.name), ['Researcher A']);
  assert.equal(hasMore, false);
  assert.equal(partial, true);
});

test('topic discovery reports an error when every OpenAlex request fails', async () => {
  await assert.rejects(() => searchResearcherCandidates(['climate adaptation'], {
    searchPeople: async () => { throw new Error('Provider unavailable'); },
  }), /OpenAlex publication researcher queries failed/);
});
