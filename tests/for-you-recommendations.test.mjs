import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deriveForYouQueries,
  dedupeForYouPapers,
  loadForYouRecommendations,
  saveForYouRecommendation,
} from '../src/lib/for-you-recommendations.mjs';

test('query derivation combines bounded interests and active projects without duplicates', () => {
  const queries = deriveForYouQueries({
    user: { research_interests: 'Climate adaptation; Robotics; climate adaptation; AI' },
    activeProjects: [
      { title: 'Robotics', goal: 'Assistive devices' },
      { title: 'Ocean health', goal: 'Microplastics' },
      { title: 'Project three', goal: 'Goal three' },
      { title: 'Project four', goal: 'Goal four' },
      { title: 'Should be outside project bound', goal: 'No query' },
    ],
  });
  assert.deepEqual(queries, ['Climate adaptation', 'Robotics', 'Robotics Assistive devices', 'Ocean health Microplastics']);
  assert.ok(queries.every(query => query.length <= 120));
});

test('dedupe uses normalized DOI and stable provider identifiers', () => {
  const papers = dedupeForYouPapers([
    [{ id: 'W1', doi: 'https://doi.org/10.1234/ABC', title: 'First version' }, { id: 'W2', title: 'Other paper' }],
    [{ id: 'W3', DOI: 'doi:10.1234/abc', title: 'Duplicate DOI' }, { id: 'W2', title: 'Duplicate source id' }],
  ]);
  assert.deepEqual(papers.map(paper => paper.title), ['First version', 'Other paper']);
});

test('empty profiles perform no searches and failures produce a real empty/error result', async () => {
  let calls = 0;
  const empty = await loadForYouRecommendations({ user: {}, activeProjects: [] }, { search: async () => { calls += 1; return []; } });
  assert.deepEqual(empty, { items: [], queryCount: 0, failedCount: 0 });
  assert.equal(calls, 0);

  const failed = await loadForYouRecommendations({ user: { research_interests: 'Neuroscience' } }, {
    search: async () => { throw new Error('gateway unavailable'); },
  });
  assert.deepEqual(failed, { items: [], queryCount: 1, failedCount: 1 });
});

test('partial searches retain deduplicated scholarly results', async () => {
  const result = await loadForYouRecommendations({
    user: { research_interests: ['Climate'] },
    activeProjects: [{ title: 'Ocean science' }],
  }, {
    search: async query => {
      if (query.startsWith('Climate')) return [{ id: 'W1', title: 'Evidence', doi: '10.1234/evidence' }];
      throw new Error('one provider query failed');
    },
  });
  assert.equal(result.failedCount, 1);
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].id, 'W1');
});

test('live search receives cancellation and aborted results are discarded', async () => {
  const controller = new AbortController();
  const pending = loadForYouRecommendations({ user: { research_interests: ['Ecology'] } }, {
    signal: controller.signal,
    search: (_query, options) => {
      assert.equal(options.signal, controller.signal);
      return new Promise(resolve => setTimeout(() => resolve([{ id: 'W1', title: 'Late result' }]), 5));
    },
  });
  controller.abort();
  const result = await pending;
  assert.equal(result.aborted, true);
  assert.deepEqual(result.items, []);
});

test('save pins every shared-library operation to the expected owner', async () => {
  const calls = [];
  const entities = { SavedPaper: {
    filter: async (...args) => { calls.push(['filter', args.at(-1)]); return []; },
    create: async (_record, ownerId) => { calls.push(['create', ownerId]); return { id: 'saved-1' }; },
  } };
  const saved = await saveForYouRecommendation({
    entities,
    expectedOwnerId: 'owner-a',
    paper: { id: 'W1', title: 'Evidence study', url: 'https://openalex.org/W1' },
  });
  assert.equal(saved.id, 'saved-1');
  assert.deepEqual(calls, [['filter', 'owner-a'], ['create', 'owner-a']]);
  await assert.rejects(saveForYouRecommendation({ entities, paper: { id: 'W2', title: 'No owner' } }), /Sign in/);
});
