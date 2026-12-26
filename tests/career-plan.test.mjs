import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCareerGoalRecord, normalizeCareerGoalTitle } from '../src/lib/career-plan.mjs';

test('career goal records use the canonical private LifeGoal shape', () => {
  assert.deepEqual(createCareerGoalRecord('  Build   a research portfolio  '), {
    title: 'Build a research portfolio',
    area: 'work',
    status: 'active',
    description: 'Career or portfolio goal. Add dated milestones to track progress.',
    milestones: [],
  });
});

test('career goal titles are trimmed and bounded', () => {
  assert.equal(normalizeCareerGoalTitle('  Apply to a PhD  '), 'Apply to a PhD');
  assert.throws(() => normalizeCareerGoalTitle(' four '), /at least 5 characters/);
  assert.throws(() => normalizeCareerGoalTitle('x'.repeat(161)), /160 characters or fewer/);
});

test('career workspace links saved goals to the existing milestone editor', () => {
  const page = readFileSync(new URL('../src/pages/Careers.jsx', import.meta.url), 'utf8');
  assert.match(page, /base44\.entities\.LifeGoal\.filter\(\{ area: 'work' \}/);
  assert.match(page, /LifeGoal\.create\(goal, owner\)/);
  assert.match(page, /\/life\/goals\?focus=/);
  assert.match(page, /milestones\?\.filter\(item => item\.complete\)/);
});

 test('career receipts reject foreign owners and mismatched records', async () => {
 const { verifiedCareerGoal } = await import('../src/lib/career-plan.mjs');
 const row = { id: 'goal-1', user_id: 'owner-a', ...createCareerGoalRecord('Build portfolio') };
 assert.equal(verifiedCareerGoal(row, 'owner-a', 'Build portfolio'), row);
 assert.throws(() => verifiedCareerGoal(row, 'owner-b'));
 assert.throws(() => verifiedCareerGoal(row, 'owner-a', 'Other goal'));
});


test('career CV selection discards stale file reads and invalidates prior consent', () => {
  const page = readFileSync(new URL('../src/pages/Careers.jsx', import.meta.url), 'utf8');
  assert.match(page, /<OwnedCareers key=\{user.id\}/);
  assert.match(page, /request !== cvReadGeneration.current/);
  assert.match(page, /event\.target\.value = ''/);
  assert.match(page, /setConsentOpen\(false\); setConsentTerms\(\[\]\)/);
  assert.match(page, /!consentOpen \|\| cvReading \|\| !consentTerms.length/);
});
