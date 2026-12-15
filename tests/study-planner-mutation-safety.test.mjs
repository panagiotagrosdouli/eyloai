import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const page = readFileSync(new URL('../src/pages/StudyPlanner.jsx', import.meta.url), 'utf8');
test('study planner binds writes to the initiating account and serializes actions', () => {
  assert.match(page, /LifeTask\.create\(savePayload, ownerId\)/);
  assert.match(page, /LifeTask\.completeRecurrence\(item.id, item.updated_date, ownerId\)/);
  assert.match(page, /if \(!ownerId \|\| operationRef.current\) return;/);
  assert.match(page, /if \(operationRef.current === operation\)/);
  assert.match(page, /setEditor\(current => \(\{ \.\.\.current, status: saved.status/);
});


test('study planner reload verifies the exact saved selection before replacing drafts', () => {
  assert.match(page, /selectedId \? loadExactStudyItem/);
  assert.match(page, /selectedResult.value\?\.id === selectedId/);
  assert.match(page, /setSelected\(latest\); setEditor\(copyItem\(latest\)\); setBaseline\(copyItem\(latest\)\)/);
  assert.match(page, /Unsaved edits will be discarded only if reload succeeds/);
  assert.match(page, /fieldset disabled=\{loading \|\| saving \|\| loadingTarget\}/);
});
