import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeProjectMissionTasks,
  projectMissionCacheKey,
  projectMissionCompletionKey,
  projectMissionProgressKey,
  readProjectMissionCache,
  readProjectMissionProgress,
} from '../src/lib/eyra-project-mission.mjs';

const validTasks = () => Array.from({ length: 4 }, (_, index) => ({
  task: `Complete project action ${index + 1}`,
  type: index === 0 ? 'read' : 'write',
  minutes: 20,
  project_area: 'Evidence synthesis',
}));

test('project task and completion storage keys are isolated by owner and date', () => {
  const date = new Date('2026-11-29T12:00:00Z');
  const revisionOne = projectMissionCacheKey('owner-a', 'project-1', date, 'revision-one');
  assert.notEqual(revisionOne, projectMissionCacheKey('owner-b', 'project-1', date, 'revision-one'));
  assert.notEqual(revisionOne, projectMissionCacheKey('owner-a', 'project-2', date, 'revision-one'));
  assert.notEqual(revisionOne, projectMissionCacheKey('owner-a', 'project-1', date, 'revision-two'));
  assert.equal(revisionOne, projectMissionCacheKey('owner-a', 'project-1', date, 'revision-one'));
  assert.doesNotMatch(revisionOne, /revision-one/);
  assert.notEqual(projectMissionProgressKey('owner-a', date), projectMissionProgressKey('owner-b', date));
  assert.equal(projectMissionCacheKey('', 'project-1', date), null);
});

test('task completion keys change when regenerated content changes without storing task text', () => {
  const task = validTasks()[0];
  const key = projectMissionCompletionKey('project-1', task, 0);
  assert.notEqual(key, projectMissionCompletionKey('project-1', { ...task, task: 'A different action' }, 0));
  assert.notEqual(key, projectMissionCompletionKey('project-1', task, 1));
  assert.doesNotMatch(key, /Complete project action/);
  assert.equal(projectMissionCompletionKey('', task, 0), null);
});

test('project task output requires four or five bounded, typed actions', () => {
  assert.deepEqual(normalizeProjectMissionTasks({ tasks: validTasks() }), validTasks());
  assert.equal(normalizeProjectMissionTasks([...validTasks(), validTasks()[0]]).length, 5);
  assert.throws(() => normalizeProjectMissionTasks(validTasks().slice(0, 3)), /incomplete project task list/);
  assert.throws(() => normalizeProjectMissionTasks([...validTasks(), validTasks()[0], validTasks()[0]]), /incomplete project task list/);
  assert.throws(() => normalizeProjectMissionTasks([{ ...validTasks()[0], minutes: 46 }, ...validTasks().slice(1)]), /incomplete project task list/);
  assert.throws(() => normalizeProjectMissionTasks([{ ...validTasks()[0], type: 'unknown' }, ...validTasks().slice(1)]), /incomplete project task list/);
});

test('cache parsing rejects corrupt or oversized suggestions instead of treating them as generated', () => {
  assert.deepEqual(readProjectMissionCache(JSON.stringify(validTasks())), validTasks());
  assert.equal(readProjectMissionCache('{bad'), null);
  assert.equal(readProjectMissionCache(JSON.stringify(validTasks().slice(0, 2))), null);
  assert.equal(readProjectMissionCache('x'.repeat(32_769)), null);
});

test('completion parsing accepts only bounded true flags', () => {
  const encodedKey = projectMissionCompletionKey('project/1', validTasks()[0], 0);
  assert.deepEqual(readProjectMissionProgress(JSON.stringify({
    'project-1_0': true,
    'project-1_1': 1,
    'not a key': true,
    [encodedKey]: true,
  })), {
    'project-1_0': true,
    [encodedKey]: true,
  });
  assert.deepEqual(readProjectMissionProgress('{bad'), {});
});
