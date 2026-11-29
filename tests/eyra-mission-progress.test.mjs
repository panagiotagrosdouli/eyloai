import test from 'node:test';
import assert from 'node:assert/strict';
import { missionProgressKey, readMissionProgress } from '../src/lib/eyra-mission-progress.mjs';

test('mission progress is namespaced by owner and local date', () => {
  const date = new Date('2026-11-29T12:00:00Z');
  assert.notEqual(missionProgressKey('user-a', date), missionProgressKey('user-b', date));
  assert.match(missionProgressKey('user/a', date), /user%2Fa/);
  assert.equal(missionProgressKey('', date), null);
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
