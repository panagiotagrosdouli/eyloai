import test from 'node:test';
import assert from 'node:assert/strict';
import { missionProgressKey, readMissionProgress } from '../src/lib/eyra-mission-progress.mjs';

test('mission progress is namespaced by owner and local date', () => {
  const date = new Date('2026-11-29T12:00:00Z');
  const mission = { tasks: [
    { task: 'Read the paper', type: 'read', estimated_minutes: 10 },
    { task: 'Find a dataset', type: 'discover', estimated_minutes: 15 },
    { task: 'Write a summary', type: 'write', estimated_minutes: 20 },
  ] };
  assert.notEqual(missionProgressKey('user-a', mission, date), missionProgressKey('user-b', mission, date));
  assert.match(missionProgressKey('user/a', mission, date), /user%2Fa/);
  assert.notEqual(missionProgressKey('user-a', mission, date), missionProgressKey('user-a', mission, new Date('2026-11-30T12:00:00Z')));
  assert.equal(missionProgressKey('', mission, date), null);
});

test('mission progress keys bind to task content without storing its text', () => {
  const date = new Date('2026-11-29T12:00:00Z');
  const missionA = { headline: 'Reading', tasks: [
    { task: 'Read the paper', type: 'read', estimated_minutes: 10 },
    { task: 'Find a dataset', type: 'discover', estimated_minutes: 15 },
    { task: 'Write a summary', type: 'write', estimated_minutes: 20 },
  ] };
  const missionB = { ...missionA, tasks: [...missionA.tasks,].map((task, index) => index === 0 ? { ...task, task: 'Read a different paper' } : task) };
  const key = missionProgressKey('user-a', missionA, date);
  assert.notEqual(key, missionProgressKey('user-a', missionB, date));
  assert.doesNotMatch(key, /Read the paper|Find a dataset/);
  assert.equal(missionProgressKey('user-a', { tasks: [] }, date), null);
});

test('stored mission progress accepts only true task flags in the current three-task mission', () => {
  assert.deepEqual(readMissionProgress('{"0":true,"1":1,"2":true,"3":true,"other":true}'), {
    0: true,
    2: true,
  });
});

test('invalid storage data safely resets and bounded task counts are enforced', () => {
  assert.deepEqual(readMissionProgress('{broken'), {});
  assert.deepEqual(readMissionProgress('[]'), {});
  assert.deepEqual(readMissionProgress('{"0":true}', 21), {});
});
