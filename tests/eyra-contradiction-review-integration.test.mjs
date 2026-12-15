import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const engine = readFileSync(new URL('../src/lib/eyra-engine.js', import.meta.url), 'utf8');
const results = readFileSync(new URL('../src/components/discovery/DiscoveryResults.jsx', import.meta.url), 'utf8');

test('the live EYRA evidence-review prompt and schema can return a contradictory excerpt', () => {
  assert.match(engine, /Mark "contradicted" when a cited abstract contains a result or conclusion that directly conflicts with the claim/);
  assert.match(engine, /When "contradicted", return one verbatim excerpt/);
  assert.match(engine, /enum: \['supported', 'contradicted', 'partial', 'unsupported', 'insufficient'\]/);
  assert.match(engine, /selectExcerptSupportedClaims\(aiAnalysis, reviews, papers\)/);
});

test('the discovery UI tells users when conflicting abstract passages caused claims to be withheld', () => {
  assert.match(results, /claims_with_conflicting_evidence/);
  assert.match(results, /EYRA withheld/);
  assert.match(results, /conflicting passages in cited abstracts/);
  assert.match(results, /does not resolve which result is correct/);
});
