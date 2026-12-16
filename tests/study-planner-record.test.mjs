import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isStudyPlannerItem, loadExactStudyItem, STUDY_TARGET_ERROR } from '../src/lib/study-planner-record.mjs';
const id = '40000000-0000-4000-8000-000000009999';
const item = { id, title: 'Older study item', area: 'study', kind: 'exam' };

test('Study Planner resolves the exact study item outside the visible list with captured owner', async () => {
  const calls = [];
  const result = await loadExactStudyItem({ repository: { get: async (...args) => { calls.push(args); return item; } }, id, ownerId: 'owner-a' });
  assert.equal(result, item);
  assert.deepEqual(calls, [[id, 'owner-a']]);
});

test('Study Planner excludes non-study records and habits from its editor', async () => {
  for (const other of [null, { ...item, area: 'personal' }, { ...item, kind: 'habit' }, { ...item, id: 'foreign' }]) {
    await assert.rejects(loadExactStudyItem({ repository: { get: async () => other }, id, ownerId: 'owner-a' }), { message: STUDY_TARGET_ERROR });
  }
  assert.equal(isStudyPlannerItem({ area: 'study', kind: 'habit' }), false);
  assert.equal(isStudyPlannerItem({ area: 'study', kind: 'task' }), true);
});

test('Study Planner fails closed for invalid links and avoids replacing unsaved edits', async () => {
  let calls = 0;
  await assert.rejects(loadExactStudyItem({ repository: { get: async () => { calls++; } }, id: '../foreign', ownerId: 'owner-a' }), { message: STUDY_TARGET_ERROR });
  assert.equal(calls, 0);
  const source = readFileSync(new URL('../src/pages/StudyPlanner.jsx', import.meta.url), 'utf8');
  assert.match(source, /if \(loading \|\| loadingRef\.current \|\| saving \|\| operationRef\.current \|\| !user\?\.id \|\| dirty \|\| handledFocus\.current === focusId\) \{\s*setLoadingTarget\(false\);\s*return;\s*\}/);
  assert.match(source, /targetLoadingRef\.current = true;\s*setLoadingTarget\(true\)/);
  assert.match(source, /setSelected\(null\);\s*setEditor\(EMPTY_ITEM\);\s*setBaseline\(EMPTY_ITEM\);\s*setNotice\(''\);\s*setError\(STUDY_TARGET_ERROR\)/);
  assert.match(source, /!active \|\| ownerRef\.current !== ownerId \|\| operationRef\.current/);
  assert.match(source, /<fieldset disabled=\{loading \|\| saving \|\| loadingTarget\}/);
  assert.match(source, /window\.confirm\(dirty/);
  assert.match(source, /LifeTask\.delete\(item\.id, ownerId\)/);
  assert.match(source, /receipt\?\.id !== item\.id/);
});
