import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../src/components/discovery/DiscoveryResults.jsx', import.meta.url), 'utf8');

test('discovery funding saves are owner-scoped, deduplicated and failure-safe', () => {
  assert.match(source, /saveFundingOpportunity = async/);
  assert.match(source, /saveOrAttach\('SavedOpportunity', 'source_id'/);
  assert.match(source, /await ownerSession\(\);/);
  assert.match(source, /Could not save opportunity/);
  assert.match(source, /disabled=\{savingOpportunityKeys\.has/);
  assert.doesNotMatch(source, /await base44\.entities\.SavedOpportunity\.create\(/);
});
