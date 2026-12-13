import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createPitchDeckOperationGate } from '../src/lib/pitch-deck-operations.mjs';

test('presentation generation and import cannot overlap', () => {
  const gate = createPitchDeckOperationGate();
  const first = gate.begin();
  assert.ok(first);
  assert.equal(gate.busy(), true);
  assert.equal(gate.begin(), null);
  assert.equal(gate.isCurrent(first), true);
  assert.equal(gate.finish(first), true);
  assert.equal(gate.busy(), false);
});

test('cancellation aborts the request and ignores late completion after a new operation', () => {
  const gate = createPitchDeckOperationGate();
  const first = gate.begin();
  gate.cancel();
  assert.equal(first.signal.aborted, true);
  assert.equal(gate.isCurrent(first), false);
  const second = gate.begin();
  assert.equal(gate.finish(first), false);
  assert.equal(gate.isCurrent(second), true);
  assert.equal(gate.busy(), true);
  gate.finish(second);
  assert.equal(gate.busy(), false);
});

test('presentation UI preserves edited decks, passes cancel signals and resets on owner changes', () => {
  const source = readFileSync(new URL('../src/pages/PitchDeckBuilder.jsx', import.meta.url), 'utf8');
  assert.match(source, /<OwnedPitchDeckBuilder key=\{user.id\}/);
  assert.match(source, /deck && edited && !window\.confirm/);
  assert.match(source, /return \(\) => \{ current\.cancel\(\); \}/);
  assert.match(source, /searchAllPapers\(submittedQuery, \{ signal: operation.signal \}\)/);
  assert.match(source, /searchFundingOpportunities\(submittedQuery, 8, \{ signal: operation.signal \}, ownerId\)/);
  assert.match(source, /response_json_schema: SLIDE_SCHEMA,\s*signal: operation.signal/);
  assert.match(source, /if \(!gate.current.isCurrent\(operation\)\) return;\s*const validatedDeck/);
  assert.match(source, /if \(!gate.current.isCurrent\(operation\)\) return;\s*const restored/);
});

test('presentation keeps external search optional and separate from private concept and binds AI to owner', () => {
  const source = readFileSync(new URL('../src/pages/PitchDeckBuilder.jsx', import.meta.url), 'utf8');
  const funding = readFileSync(new URL('../src/lib/funding-api.js', import.meta.url), 'utf8');
  assert.match(source, /<OwnedPitchDeckBuilder key=\{user.id\} ownerId=\{user.id\}/);
  assert.match(source, /const submittedQuery = publicQuery.trim\(\)/);
  assert.match(source, /submittedQuery \? searchAllPapers\(submittedQuery,[^\n]+: Promise.resolve\(\[\]\)/);
  assert.match(source, /submittedQuery \? searchFundingOpportunities\(submittedQuery,[^\n]+: Promise.resolve\(\{ items: \[\] \}\)/);
  assert.doesNotMatch(source, /(?:searchAllPapers|searchFundingOpportunities)\(submittedIdea/);
  assert.match(source, /expected_user_id: ownerId/);
  assert.match(source, /setIdea\(restored.query\);\s*setPublicQuery\(''\)/);
  assert.match(funding, /protectedApiFetch\([^\n]+options, expectedUserId\)/);
  assert.match(funding, /await readProtectedJson\(response\)/);
});
