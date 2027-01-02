import test from 'node:test';
import assert from 'node:assert/strict';
import { searchResearchPeopleByPublications } from '../src/lib/eyra-api.js';
import { collectEyraEvidence } from '../src/lib/eyra-evidence-fanout.mjs';
import { buildEyraCommandEvidence } from '../src/lib/eyra-command-evidence.mjs';
import { peopleOfPapers } from '../src/lib/paper-people.mjs';

const author = (n, name, institution) => ({ author_id: `https://openalex.org/A${n}`, author_name: name, institutions: institution ? [{ id: 'https://openalex.org/I1', name: institution }] : [] });
const papers = [
  { title: 'Sleep one', year: 2021, url: 'https://example.org/1', authorships: [author(1, 'Ada Smith'), author(2, 'Bo Lee'), author(3, 'Cy Roy')] },
  { title: 'Sleep two', year: 2022, doi: '10.1000/two', authorships: [author(4, 'Di Fox'), author(2, 'Bo Lee', 'Athens University')] },
  { title: 'Withdrawn', is_retracted: true, authorships: [author(5, 'Ed Hay')] },
  { title: 'No authorships' },
];

test('people are ranked by the found papers they wrote, and each shows which', () => {
  const people = peopleOfPapers(papers);
  assert.deepEqual(people.map(person => person.name), ['Bo Lee', 'Ada Smith', 'Cy Roy', 'Di Fox']);
  assert.equal(people[0].institution, 'Athens University');
  assert.deepEqual(people[0].papers.map(paper => paper.url), ['https://example.org/1', 'https://doi.org/10.1000/two']);
  assert.deepEqual(peopleOfPapers(null), []);
});

test('an EYRA topic question also brings the researchers, without another request', async () => {
  let calls = 0;
  const unexpected = () => { calls += 1; return []; };
  const packet = await collectEyraEvidence({ papers: true, people: false, funding: false }, 'sleep', undefined, {
    searchPapers: async () => ({ papers: papers.map(paper => ({ ...paper, url: 'https://example.org/1' })) }), searchAuthors: unexpected, searchInstitutions: unexpected, searchFunding: unexpected, buildEvidence: buildEyraCommandEvidence,
  });
  assert.equal(calls, 0);
  assert.deepEqual(packet.sources.filter(source => source.type === 'Researcher').map(source => source.title), ['Bo Lee', 'Ada Smith', 'Cy Roy', 'Di Fox']);
});

test('topic search puts the person with most matching papers first', async () => {
  const original = globalThis.fetch;
  const work = (title, ...ids) => ({ id: 'https://openalex.org/W1', title, publication_year: 2024, authorships: ids.map(id => ({ author: { id: `https://openalex.org/A${id}`, display_name: `Person ${'ABCDEFG'[id]}son` }, institutions: [] })) });
  globalThis.fetch = async () => Response.json({ results: [work('First', 1, 2, 3), work('Second', 4, 2, 5)] });
  try {
    const people = await searchResearchPeopleByPublications('sleep memory', 3);
    assert.equal(people.length, 3);
    assert.equal(people[0].id, 'https://openalex.org/A2');
    assert.deepEqual(people[0].papers.map(paper => paper.title), ['First', 'Second']);
  } finally { globalThis.fetch = original; }
});
