import test from 'node:test';
import assert from 'node:assert/strict';

import { combineInstitutions, searchOpenAlexAuthors, searchResearchPeopleByPublications } from '../src/lib/eyra-api.js';

test('discovers real paper authors when a multiword OpenAlex author search is empty', async (t) => {
  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (url) => {
    const parsed = new URL(String(url));
    requests.push(parsed.pathname);
    if (parsed.pathname === '/authors') {
      return new Response(JSON.stringify({ results: [] }), { status: 200 });
    }
    if (parsed.pathname === '/works') {
      return new Response(JSON.stringify({
        results: [{
          id: 'https://openalex.org/W2794543671',
          authorships: [{
            author: {
              id: 'https://openalex.org/A5033953081',
              display_name: 'Nelly M. Cruz',
              orcid: 'https://orcid.org/0000-0002-9040-6957',
            },
            institutions: [{
              display_name: 'University of Washington',
              country_code: 'US',
            }],
          }],
        }],
      }), { status: 200 });
    }
    throw new Error(`Unexpected OpenAlex endpoint: ${parsed.pathname}`);
  };
  t.after(() => { globalThis.fetch = originalFetch; });

  const researchers = await searchOpenAlexAuthors('CRISPR gene editing', 8);

  assert.deepEqual(requests, ['/authors', '/works']);
  assert.equal(researchers.length, 1);
  assert.equal(researchers[0].name, 'Nelly M. Cruz');
  assert.equal(researchers[0].institution, 'University of Washington');
  assert.equal(researchers[0].profile_url, 'https://openalex.org/authors/A5033953081');
  assert.equal(researchers[0].academic_role, null);
  assert.equal(researchers[0].academic_role_verified, false);
  assert.equal(researchers[0].data_source, 'OpenAlex publication authorship');
});

test('excludes corporate and consortium author records from researcher profiles', async (t) => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    const parsed = new URL(String(url));
    assert.equal(parsed.pathname, '/authors');
    return new Response(JSON.stringify({ results: [
      { id: 'https://openalex.org/A1', display_name: 'Nelly M. Cruz' },
      { id: 'https://openalex.org/A2', display_name: 'Asia-Pacific Climate Change Adaptation Network' },
      { id: 'https://openalex.org/A3', display_name: 'Connecticut Governor Steering Committee' },
      { id: 'https://openalex.org/A4', display_name: 'Excellence in Agronomy for Sustainable Intensification and Climate Change Adaptation' },
    ] }), { status: 200 });
  };
  t.after(() => { globalThis.fetch = originalFetch; });

  const researchers = await searchOpenAlexAuthors('Cruz climate change adaptation', 8);

  assert.deepEqual(researchers.map(person => person.name), ['Nelly M. Cruz']);
});

test('cleans doctoral search terms and keeps later publication pages on the configured gateway', async (t) => {
  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async url => {
    const parsed = new URL(String(url));
    requests.push(parsed);
    return new Response(JSON.stringify({ meta: { count: 51 }, results: [{
      authorships: [{
        author: { id: 'https://openalex.org/A5033953081', display_name: 'Nelly M. Cruz' },
        institutions: [],
      }],
    }] }), { status: 200 });
  };
  t.after(() => { globalThis.fetch = originalFetch; });

  const people = await searchResearchPeopleByPublications('PhD in robotics', 5, {
    page: 2,
    proxyBaseUrl: 'https://gateway.example.test',
  });

  assert.equal(people.length, 1);
  assert.equal(people.hasMore, true);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].origin, 'https://gateway.example.test');
  assert.equal(requests[0].pathname, '/api/discovery');
  assert.equal(requests[0].searchParams.get('provider'), 'openalex_works');
  assert.equal(requests[0].searchParams.get('q'), 'robotics');
  assert.equal(requests[0].searchParams.get('page'), '2');
});

test('all-authors mode retains every individual author on the bounded works page', async (t) => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ results: [{
    authorships: Array.from({ length: 32 }, (_, index) => ({
      author: {
        id: `https://openalex.org/A${1000 + index}`,
        display_name: `Researcher Person ${index + 1}`,
      },
      institutions: [],
    })),
  }] });
  t.after(() => { globalThis.fetch = originalFetch; });

  const people = await searchResearchPeopleByPublications('robotics', 5, {
    includeAllAuthors: true,
    proxyBaseUrl: 'https://gateway.example.test',
  });

  assert.equal(people.length, 32, 'the per-author cap is disabled only for the explicit all-authors request');
  assert.equal(people[0].name, 'Researcher Person 1');
  assert.equal(people.at(-1).name, 'Researcher Person 32');
});

test('doctoral abbreviations and case-insensitive country filters preserve matching second affiliations', async (t) => {
  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async url => {
    const requested = new URL(String(url));
    requests.push(requested);
    return Response.json({ results: [{
      authorships: [{
        author: { id: 'https://openalex.org/A5033953081', display_name: 'Nelly M. Cruz' },
        institutions: [
          { display_name: 'First University', country_code: 'GB' },
          { display_name: 'Second University', country_code: 'us' },
        ],
      }, {
        author: { id: 'https://openalex.org/A5033953082', display_name: 'Other Researcher' },
        institutions: [{ display_name: 'Other University', country_code: 'DE' }],
      }],
    }] });
  };
  t.after(() => { globalThis.fetch = originalFetch; });

  const researchers = await searchResearchPeopleByPublications('Ph.D. in robotics', 8, {
    country: 'us', page: 2, proxyBaseUrl: 'https://gateway.example.test',
  });
  assert.equal(requests.length, 1);
  assert.equal(requests[0].searchParams.get('q'), 'robotics');
  assert.equal(requests[0].searchParams.get('page'), '2');
  assert.deepEqual(researchers.map(person => person.name), ['Nelly M. Cruz']);
  assert.equal(researchers[0].country, 'US');
  assert.equal(researchers[0].institution, 'Second University');
});

test('a topic returns the people and universities behind its papers, not accidental name matches', async (t) => {
  const originalFetch = globalThis.fetch;
  const work = (offset, institution) => ({ authorships: [0, 1, 2].map(index => ({
    author: { id: `https://openalex.org/A${offset + index}`, display_name: `Person Number${offset + index}` },
    institutions: [institution],
  })) });
  const one = { id: 'https://openalex.org/I1', display_name: 'First University', ror: 'https://ror.org/04gnjpq42', country_code: 'GR' };
  const two = { id: 'https://openalex.org/I2', display_name: 'Second University', country_code: 'US' };
  globalThis.fetch = async url => Response.json({ results: new URL(String(url)).pathname === '/authors'
    ? [{ id: 'https://openalex.org/A1', display_name: 'NIH-CRISPR' }, { id: 'https://openalex.org/A2', display_name: 'Archana Shankar' }]
    : [work(10, two), work(20, one), work(30, one)] });
  t.after(() => { globalThis.fetch = originalFetch; });

  const people = await searchOpenAlexAuthors('CRISPR', 4);
  assert.deepEqual(people.map(person => person.name), ['Person Number10', 'Person Number12', 'Person Number20', 'Person Number22']);
  assert.deepEqual(people.institutions.map(item => [item.name, item.matching_works]), [['First University', 2], ['Second University', 1]]);
  assert.deepEqual(combineInstitutions([{ id: two.id, name: 'Second University' }], people).map(item => item.name), ['Second University', 'First University']);
  assert.deepEqual((await searchOpenAlexAuthors('shankar', 4)).map(person => person.name), ['Archana Shankar']);
});
