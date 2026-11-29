import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STARTER_GOALS, findStarterGoal } from '../src/lib/onboarding-goals.mjs';

test('starter goals map to supported owner-scoped goal areas and real product routes', () => {
  assert.equal(new Set(STARTER_GOALS.map(goal => goal.id)).size, STARTER_GOALS.length);
  for (const goal of STARTER_GOALS) {
    assert.ok(goal.title.length > 0);
    assert.ok(['personal', 'research', 'study', 'work'].includes(goal.area));
    assert.match(goal.href, /^\/(search|study-planner|life)$/);
  }
});

test('unknown onboarding goal selections fail closed', () => {
  assert.equal(findStarterGoal('not-a-goal'), null);
  assert.equal(findStarterGoal(null), null);
  assert.equal(findStarterGoal('study').title, 'Plan my first study session');
});

test('signed-in home shows onboarding only after the owner profile loads', () => {
  const home = readFileSync(new URL('../src/components/dashboard/EyraHome.jsx', import.meta.url), 'utf8');
  assert.match(home, /loaded && !profileError && ownerId && !profile\?\.user\?\.user_type/);
  assert.match(home, /<UserTypeOnboarding \/>/);
});

test('onboarding creates a private starter goal before routing to its product', () => {
  const onboarding = readFileSync(new URL('../src/components/eyra/UserTypeOnboarding.jsx', import.meta.url), 'utf8');
  assert.match(onboarding, /base44\.entities\.LifeGoal\.filter\(\{ title: goal\.title \}/);
  assert.match(onboarding, /base44\.entities\.LifeGoal\.create\(/);
  assert.ok(onboarding.indexOf('base44.entities.LifeGoal.create(') < onboarding.indexOf('base44.auth.updateMe('));
  assert.match(onboarding, /navigate\(goal\.href\)/);
});

test('onboarding creates or recovers one actionable first task before completing the profile', () => {
  const onboarding = readFileSync(new URL('../src/components/eyra/UserTypeOnboarding.jsx', import.meta.url), 'utf8');
  assert.match(onboarding, /LifeTask\.filter\(\{ title: goal\.taskTitle \}/);
  assert.match(onboarding, /LifeTask\.create\([\s\S]*?title: goal\.taskTitle[\s\S]*?status: 'todo'[\s\S]*?area: goal\.area[\s\S]*?kind: goal\.taskKind/);
  assert.ok(onboarding.indexOf('base44.entities.LifeTask.create(') < onboarding.indexOf('base44.auth.updateMe('));
  assert.match(onboarding, /matching private task/);
  assert.ok(STARTER_GOALS.every(goal => goal.taskTitle && goal.taskDescription && ['task', 'study'].includes(goal.taskKind)));
});
