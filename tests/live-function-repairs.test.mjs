// Each case below reproduces a fault seen on the live site on 2 January 2027.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compactQuery } from '../src/lib/eyra-retrieval-plan.mjs';
import { greekTopicTerms } from '../src/lib/greek-research-terms.mjs';
import { buildScholarlyQuery } from '../src/lib/scholarly-query.mjs';
import { projectSearchTerms } from '../src/lib/home/day-board.mjs';
import { PROJECT_TEMPLATE_GOALS } from '../src/lib/project-template-goals.mjs';
import { fundingCoverageNotice, fundingPromptRecords } from '../src/lib/funding-prompt.mjs';
import { createScholarlyResilience } from '../server/scholarly-resilience.mjs';
import { parseUniversityFeed } from '../server/university-jobs.mjs';
import { combineCareerSearchResults } from '../src/lib/careers-api.js';

test('a Greek question reaches the indexes as English topic words, not as a sentence', () => {
  assert.equal(compactQuery('Απάντησε στα ελληνικά σε δύο προτάσεις: τι είναι το SLAM στη ρομποτική;', ''), 'slam robotics');
  assert.equal(compactQuery('Ποια είναι η επίδραση του ύπνου στη μνήμη των ηλικιωμένων;', ''), 'effects sleep memory older adults');
  assert.match(compactQuery('Βρες έρευνες για την τεχνητή νοημοσύνη στην εκπαίδευση', ''), /artificial intelligence education/);
});

test('a Greek topic that is mostly unknown keeps its own words', () => {
  assert.equal(greekTopicTerms('Τι λένε οι μελέτες για το γλωσσάρι των Ρομά;'), null);
  assert.equal(greekTopicTerms('sleep and memory'), null);
});

test('request words are not required of every arXiv or Europe PMC record', () => {
  assert.equal(buildScholarlyQuery('arxiv', 'Explain how transformers work in protein folding'), '(all:"transformers") AND (all:"work") AND (all:"protein") AND (all:"folding")');
  assert.equal(buildScholarlyQuery('arxiv', 'research'), '(all:"research")');
});

test('template wording is never used as the topic of a project', () => {
  for (const goal of Object.values(PROJECT_TEMPLATE_GOALS)) assert.equal(projectSearchTerms({ title: 'robotics', goal }), 'robotics');
});

test('fifteen long funding notices fit one EYRA request with every id kept', () => {
  const items = Array.from({ length: 15 }, (_, index) => ({
    id: `grant-${index}`, title: 'T'.repeat(400), agency: 'A'.repeat(300), description: 'word '.repeat(4000),
    eligibility: 'E'.repeat(5000), amount: 'B'.repeat(9000), deadline: '2027-03-01', categories: ['c'.repeat(900)],
  }));
  const text = fundingPromptRecords(items);
  assert.ok(text.length < 20_000, String(text.length));
  assert.deepEqual(text.split('\n').map(line => JSON.parse(line).id), items.map(item => item.id));
  assert.equal(fundingPromptRecords([]), '');
});

test('the funding notice names the source that failed, or says what was left out', () => {
  assert.match(fundingCoverageNotice({ partial_results: true, unavailable_sources: ['Grants.gov'] }), /^Grants\.gov did not answer/);
  assert.match(fundingCoverageNotice({ partial_results: true, unavailable_sources: [] }), /left out/);
  assert.equal(fundingCoverageNotice({ partial_results: false }), '');
});

test('parallel requests to one index wait for their turn instead of being refused', async () => {
  const resilience = createScholarlyResilience();
  let running = 0;
  const call = key => resilience.execute('openalex_works', key, async () => {
    running += 1;
    assert.equal(running, 1);
    await new Promise(resolve => setTimeout(resolve, 30));
    running -= 1;
    return { status: 200, body: Buffer.from(key), cacheable: false };
  }, { minGapMs: 0, maxWaitMs: 2000 });
  const results = await Promise.all(['papers', 'authors', 'institutions'].map(call));
  assert.deepEqual(results.map(result => result.status), [200, 200, 200]);
});

test('a saved discovery with an empty 201 reply is not a failed check', async () => {
  const previousFetch = globalThis.fetch;
  const saved = { ...process.env };
  Object.assign(process.env, { CRON_SECRET: 'cron', SUPABASE_URL: 'https://example.supabase.co', VITE_SUPABASE_URL: 'https://example.supabase.co', VITE_SUPABASE_ANON_KEY: 'public', SUPABASE_SECRET_KEY: 'sb_secret_fixture' });
  const patches = [];
  globalThis.fetch = async (input, options = {}) => {
    const url = String(input);
    if (url.includes('api.openalex.org')) return Response.json({ meta: { count: 1 }, results: [{ id: 'https://openalex.org/W1', title: 'New work', doi: 'https://doi.org/10.1/x', publication_date: '2027-01-01' }] });
    if (options.method === 'POST') return new Response('', { status: 201 });
    if (options.method === 'PATCH') { patches.push(JSON.parse(String(options.body)).data); return new Response(null, { status: 204 }); }
    if (url.includes('/watchlists')) return Response.json([{ id: 'w1', user_id: 'u1', data: { query: 'robotics', type: 'topic', active: true } }]);
    return Response.json([]);
  };
  try {
    const { default: handler } = await import('../api/monitor.js');
    const response = { setHeader() {}, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; }, end() { return this; } };
    await handler({ method: 'GET', headers: { authorization: 'Bearer cron' }, query: {} }, response);
    assert.equal(response.body.failed, 0, JSON.stringify(response.body));
    assert.equal(response.body.inserted, 1);
    assert.equal(patches.at(-1).lastCheckStatus, 'success');
  } finally {
    globalThis.fetch = previousFetch;
    for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
    Object.assign(process.env, saved);
  }
});

const feed = { employer: 'University of Nottingham', url: 'https://jobs.nottingham.ac.uk/rss/rss.aspx?cat=213' };
const entry = (title, ref, closing, category = 'Studentships', host = 'jobs.nottingham.ac.uk') => `<item><title><![CDATA[${title}]]></title><link>https://${host}/rss/click.aspx?ref=${ref}</link><description><![CDATA[<p>Closing Date: ${closing}<br /></p>]]></description><category><![CDATA[${category}]]></category><pubDate>Fri, 18 Dec 2026 00:00:00 GMT</pubDate></item>`;

test('university feeds give current PhD roles with a deadline and a link to the source', () => {
  const now = Date.parse('2027-01-02T09:00:00Z');
  const xml = `<rss version="2.0"><channel>${entry('PhD Studentship: Electric Machines &amp; Materials', 'ENG424', '26 Feb 2027')}${entry('PhD Studentship: closed', 'OLD1', '05 Nov 2026')}${entry('PhD elsewhere', 'X', '26 Feb 2027', 'Studentships', 'example.org')}</channel></rss>`;
  const items = parseUniversityFeed(xml, feed, now);
  assert.equal(items.length, 1);
  assert.equal(items[0].title, 'PhD Studentship: Electric Machines & Materials');
  assert.equal(items[0].deadline, '2027-02-26');
  assert.equal(items[0].source_url, 'https://jobs.nottingham.ac.uk/rss/click.aspx?ref=ENG424');
  assert.equal(combineCareerSearchResults([], items, 'PhD').length, 1);
  assert.throws(() => parseUniversityFeed('<html>maintenance</html>', feed), /unrecognized/);
});

test('a whole-university feed keeps research posts only', () => {
  const xml = `<rss><channel>${entry('Research Fellow in Psychology', 'A', '26 Feb 2027', 'Research')}${entry('Gardener', 'B', '26 Feb 2027', 'Operational')}</channel></rss>`;
  assert.deepEqual(parseUniversityFeed(xml, { ...feed, categories: /research|academic|student/i }, Date.parse('2027-01-02')).map(item => item.title), ['Research Fellow in Psychology']);
});

test('status and error messages stay readable on the light theme', () => {
  for (const file of ['ForgotPassword', 'ResetPassword', 'AuthCallback', 'Opportunities', 'OpportunityRadar', 'Challenges', 'GrantBuilder']) {
    const source = readFileSync(new URL(`../src/pages/${file}.jsx`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /(?<![:\w-])text-(?:red|amber|green|emerald)-(?:50|100|200|300)\b/, file);
  }
});

test('a topic finds the institutions of matching authors when no institution carries its name', async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async input => {
    const url = decodeURIComponent(String(input));
    if (url.includes('institutions')) return Response.json({ results: [] });
    return Response.json({ meta: { count: 1 }, results: [{ authorships: [{ author: { id: 'https://openalex.org/A1', display_name: 'Maria Lopez' }, institutions: [{ id: 'https://openalex.org/I9', display_name: 'Example University', country_code: 'ES' }] }] }] });
  };
  try {
    const { searchOpenAlexInstitutions, searchOpenAlexAuthors } = await import('../src/lib/eyra-api.js');
    const found = await searchOpenAlexInstitutions('federated learning', 5, { throwOnError: true, publicationFallback: true });
    assert.deepEqual(found.map(item => [item.name, item.matching_works]), [['Example University', 1]]);
    assert.deepEqual(await searchOpenAlexInstitutions('federated learning', 5, { throwOnError: true }), []);
    globalThis.fetch = async () => Response.json({ results: ['Climate Adaptation Services', 'UMN Climate Adaptation Partnership', 'Climate Adaptation in Deltas and Coasts'].map((display_name, index) => ({ id: `https://openalex.org/A${index}`, display_name })) });
    assert.deepEqual(await searchOpenAlexAuthors('Climate adaptation', 8, { throwOnError: true, publicationFallback: false }), []);
  } finally { globalThis.fetch = previousFetch; }
});

test('a ranking that leaves out records is accepted and stays within the answer limit', () => {
  for (const page of ['Opportunities', 'OpportunityRadar', 'Challenges']) {
    const source = readFileSync(new URL(`../src/pages/${page}.jsx`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /minItems: verified\.length/, page);
    assert.match(source, /maxItems: Math\.min\(MAX_RANKED_RECORDS, verified\.length\)/, page);
    assert.match(source, /\$\{RANKING_LENGTH_RULE\}/, page);
  }
});
