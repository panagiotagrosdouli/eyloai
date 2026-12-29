import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');
test('public discovery visual changes retain actual search, save and citation actions', () => {
  const ui = read('pages/PublicDiscovery.jsx');
  for (const marker of ['premium-public-search-form','premium-public-paper-list','premium-public-results-banner','runGuidedSearch','toggleSavedPaper','exportCitations','SourceRecordDetails']) assert.ok(ui.includes(marker),marker);
});
test('landing visual preview is explicitly illustrative and retains the original research search', () => {
  const landing = read('pages/Landing.jsx');
  for (const marker of ['premium-landing-hero','premium-landing-preview','Interactive product walkthrough · illustrative','<LandingPreview />','landing-research-query','/register']) assert.ok(landing.includes(marker), marker);
});
