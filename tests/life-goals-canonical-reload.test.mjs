import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../src/pages/LifeGoals.jsx', import.meta.url), 'utf8');
test('LifeGoals scopes refreshes and verifies selected goal before replacing draft', () => {
  assert.match(source, /<OwnedLifeGoals key=\{user.id\}/);
  assert.match(source, /generation !== loadGeneration.current/);
  assert.match(source, /LifeGoal\.get\(selectedId, ownerId\)/);
  assert.match(source, /Unsaved edits will be discarded only if reload succeeds/);
  assert.match(source, /fieldset disabled=\{loading \|\| saving\}/);
  assert.match(source, /receipt\?\.id !== selected.id/);
  assert.match(source, /Add or clear the pending milestone before saving/);
});


test('goal links resolve exact owner-scoped records and pending milestones block background replacement', () => {
  assert.match(source, /!focusedGoalRef.current && !dirty && !pendingMilestone/);
  assert.match(source, /selected\?\.id \|\| focusId \|\| null/);
  assert.match(source, /if \(dirty \|\| pendingMilestone \|\| saving\)/);
});
