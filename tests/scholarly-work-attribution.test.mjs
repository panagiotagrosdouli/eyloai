import test from 'node:test';
import assert from 'node:assert/strict';
import { searchOpenAlexWorks } from '../src/lib/eyra-api.js';

test('OpenAlex work results retain verified author IDs and PMC identifiers', async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async () => new Response(JSON.stringify({ results: [{
    id: 'https://openalex.org/W123',
    doi: 'https://doi.org/10.0000/example',
    pmcid: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12345/',
    title: 'A source-indexed paper',
    type: 'article',
    authorships: [{ author: { id: 'https://openalex.org/A123', display_name: 'Casey Researcher' } }],
    open_access: { is_oa: true },
  }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });

  const [paper] = await searchOpenAlexWorks('source indexed paper', 1);
  assert.deepEqual(paper.author_ids, ['https://openalex.org/A123']);
  assert.equal(paper.pmcid, 'PMC12345');
  assert.equal(paper.open_access, true);
});

test('OpenAlex search omits non-publication catalog records and never guesses a missing type', async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async () => new Response(JSON.stringify({ results: [
    {
      id: 'https://openalex.org/W100',
      title: 'Machine Learning: Interpretability for Education',
      type: 'other',
      abstract_inverted_index: { 'A specialised research publication': [0, 1, 2, 3] },
      authorships: [],
    },
    {
      id: 'https://openalex.org/W101',
      title: 'A record with an unknown type',
      authorships: [{ author: { id: 'https://openalex.org/A101', display_name: 'Alex Researcher' } }],
    },
    {
      id: 'https://openalex.org/W102',
      title: 'A type-less record with a publisher description',
      abstract_inverted_index: { 'A publisher description': [0, 1, 2] },
      authorships: [],
    },
    {
      id: 'https://openalex.org/W103',
      title: 'A verified article with authors',
      type: 'article',
      authorships: [{ author: { id: 'https://openalex.org/A103', display_name: 'Sam Scholar' } }],
    },
    ...['book-review', 'conference-abstract', 'data-paper', 'software-paper'].map((type, index) => ({
      id: `https://openalex.org/W${104 + index}`,
      title: `A verified ${type} with authors`,
      type,
      authorships: [{ author: { id: `https://openalex.org/A${104 + index}`, display_name: 'Researcher' } }],
    })),
  ] }), { status: 200, headers: { 'Content-Type': 'application/json' } });

  const papers = await searchOpenAlexWorks('machine learning interpretability', 10);
  assert.deepEqual(papers.map(paper => paper.id), [
    'https://openalex.org/W103',
    'https://openalex.org/W104',
    'https://openalex.org/W105',
    'https://openalex.org/W106',
    'https://openalex.org/W107',
  ]);
  assert.deepEqual(papers.slice(1).map(paper => paper.type), ['book-review', 'conference-abstract', 'data-paper', 'software-paper']);
  assert.equal(papers[0].type, 'article');
});
