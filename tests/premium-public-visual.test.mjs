import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');
test('public discovery visual changes retain actual search, save and citation actions', () => {
  const ui = read('pages/PublicDiscovery.jsx');
  for (const marker of ['premium-public-search-form','premium-public-paper-list','premium-public-results-banner','runGuidedSearch','toggleSavedPaper','exportCitations','SourceRecordDetails']) assert.ok(ui.includes(marker),marker);
});
test('landing shows labelled product screens and retains the original research search', () => {
  const landing = read('pages/Landing.jsx');
  for (const marker of ['stage-hero','<WhatEyloDoes copy={copy} />','<StartWithEmail ','landing-research-query','/register']) assert.ok(landing.includes(marker), marker);
  assert.match(read('components/marketing/WhatEyloDoes.jsx'), /Screens from EYLO with example data\./);
  // The email goes through router state, never into a URL.
  const start = read('components/marketing/StartWithEmail.jsx');
  assert.match(start, /navigate\("\/register", \{ state: \{ email: email\.trim\(\) \} \}\)/);
  assert.doesNotMatch(start, /encodeURIComponent|\?email=/);
});
