import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const component = await readFile(new URL('../src/components/eyra/DailyMissions.jsx', import.meta.url), 'utf8');
const page = await readFile(new URL('../src/pages/ForYou.jsx', import.meta.url), 'utf8');

test('active For You workflow binds generated missions and progress to the authenticated profile owner', () => {
  assert.match(page, /<DailyMissions projects=\{activeProjects\} ownerId=\{profile\?\.user\?\.id\}/);
  assert.match(component, /projectMissionCacheKey\(ownerId, project\.id\)/);
  assert.match(component, /projectMissionProgressKey\(ownerId, new Date\(\)\)/);
  assert.match(component, /projectMissionCompletionKey\(project\.id, task, index\)/);
  assert.match(component, /completionState\.storageKey === storageKey/);
  assert.match(component, /setCompletionState\(\{ storageKey, values: next \}\)/);
  assert.match(component, /if \(!ownerId\)/);
});

test('active task generation validates outputs, ignores stale requests and reports retryable failures', () => {
  assert.match(component, /normalizeProjectMissionTasks\(result\)/);
  assert.match(component, /generation !== requestGeneration\.current/);
  assert.match(component, /Check the AI service and try again/);
  assert.match(component, /Retry today’s tasks/);
  assert.doesNotMatch(component, /requestError\.message/);
});
