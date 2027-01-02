import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { jobsVerdict, paperCount, paperVerdict } from '../scripts/check-live-data.mjs';
import { plainText } from '../src/lib/remotive-feed.mjs';

test('the live check counts records, not only successful responses', () => {
  assert.equal(paperCount('crossref', '{"message":{"items":[{},{}]}}'), 2);
  assert.equal(paperCount('openalex_works', '{"results":[]}'), 0);
  assert.equal(paperCount('arxiv', '<feed><entry><id>1</id></entry></feed>'), 1);
  assert.equal(paperVerdict([{ provider: 'a', count: 3 }, { provider: 'b', count: 0, reason: 'HTTP 429' }]).ok, false);
  assert.equal(paperVerdict([{ provider: 'a', count: 3 }, { provider: 'b', count: 1 }]).ok, true);
});

test('an old or missing remote jobs snapshot fails the live check', () => {
  const body = { items: [{}], remotive_snapshot_is_stale: false, remotive_snapshot_retrieved_at: '2027-01-01T13:38:00Z' };
  assert.equal(jobsVerdict(body).ok, true);
  assert.equal(jobsVerdict({ ...body, remotive_snapshot_is_stale: true }).ok, false);
  assert.equal(jobsVerdict({ ...body, remotive_snapshot_retrieved_at: null }).ok, false);
  assert.equal(jobsVerdict({ ...body, items: [] }).ok, false);
});

test('the live check runs daily with read-only access', () => {
  const workflow = readFileSync(new URL('../.github/workflows/daily-live-check.yml', import.meta.url), 'utf8');
  assert.match(workflow, /schedule:\n    - cron: '\d+ \d+ \* \* \*'/);
  assert.match(workflow, /permissions:\n  contents: read\n/);
  assert.match(workflow, /persist-credentials: false/);
  assert.doesNotMatch(workflow, /secrets\./);
});

test('common named entities in source descriptions are shown as characters', () => {
  assert.equal(plainText('intelligence &mdash; how &rsquo;it&rsquo; &unknown;'), 'intelligence — how ’it’ &unknown;');
});
