import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../src/pages/Opportunities.jsx', import.meta.url), 'utf8');

test('opportunity saves lock duplicate clicks while async', () => {
  assert.match(source, /getUsableSession\(\{ required: true, validate: true, expectedUserId: ownerId \}\)/);
  assert.match(source, /SavedOpportunity\.filter\(\{ source_id: sourceId \}, '-created_date', 1, ownerId\)/);
  assert.match(source, /SavedOpportunity\.create\([\s\S]*\}, ownerId\)/);
  assert.match(source, /Saved opportunity receipt could not be confirmed/);
  assert.match(source, /savingKeysRef\.current\.has\(saveKey\)/);
  assert.match(source, /savingKeysRef\.current\.add\(saveKey\)/);
  assert.match(source, /disabled=\{savingKeys\.has\(saveKey\)\}/);
  assert.match(source, /onClick=\{\(\) => void saveOpportunity\(opp\)\}/);
  assert.match(source, /finally \{/);
  assert.match(source, /Could not save this opportunity/);
});
