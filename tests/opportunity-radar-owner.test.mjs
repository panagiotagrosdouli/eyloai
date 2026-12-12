import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../src/pages/OpportunityRadar.jsx', import.meta.url), 'utf8');
test('Opportunity Radar preserves official facts and binds async actions to the initiating account', () => {
  assert.match(source, /<OwnedOpportunityRadar key=\{user.id\} ownerId=\{user.id\}/);
  assert.match(source, /applyFundingRanking\(verified, ranking\)/);
  assert.match(source, /expectedUserId: ownerId/);
  assert.match(source, /SavedOpportunity\.list\('-created_date', 1000, ownerId\)/);
  assert.match(source, /source_id: opp.source_id,\s*\}, ownerId\)/);
  assert.match(source, /scanOperation.current\?\.abort\(\)/);
  assert.match(source, /signal: operation.signal/);
});


test('public search excludes private profile and AI ranking is opt-in', () => {
  assert.match(source, /useState\(false\);[\s\S]*scannedQuery/);
  assert.match(source, /const searchQuery = publicQuery.trim\(\)/);
  assert.match(source, /if \(allowAi && verified.length > 0\)/);
  assert.match(source, /me\?\.id !== ownerId/);
});

test('both private AI prompts carry an explicit initiating owner into EYRA', () => {
  assert.equal((source.match(/InvokeLLM\(\{\s*signal: operation.signal,\s*expected_user_id: ownerId,/g) || []).length, 2);
});
