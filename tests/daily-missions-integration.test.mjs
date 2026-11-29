import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const component = await readFile(new URL('../src/components/eyra/DailyMissions.jsx', import.meta.url), 'utf8');
const page = await readFile(new URL('../src/pages/ForYou.jsx', import.meta.url), 'utf8');

test('active For You workflow binds generated missions and progress to the authenticated profile owner', () => {
  assert.match(page, /<DailyMissions projects=\{activeProjects\} ownerId=\{profile\?\.user\?\.id\}/);
  assert.match(component, /projectMissionCacheKey\(ownerId, project\.id, new Date\(\), projectRevision\)/);
  assert.match(component, /project\.updated_date \?\? ''/);
  assert.match(component, /project\.status, project\.milestones, project\.tasks/);
  assert.match(component, /projectMissionProgressKey\(ownerId, new Date\(\)\)/);
  assert.match(component, /projectMissionCompletionKey\(project\.id, task, index\)/);
  assert.match(component, /completionState\.storageKey === storageKey/);
  assert.match(component, /setCompletionState\(\{ storageKey, values: next \}\)/);
  assert.match(component, /if \(!ownerId\)/);
});

test('active task generation validates outputs, ignores stale requests and reports retryable failures', () => {
  assert.match(component, /normalizeProjectMissionTasks\(result\)/);
  assert.match(component, /generation !== requestGeneration\.current/);
  assert.match(component, /SavedPaper\.list\('-created_date', 10, ownerId\)/);
  assert.match(component, /signal: controller\.signal/);
  assert.match(component, /activeRequestRef\.current\?\.abort\(\)/);
  const paperFetch = component.indexOf("await base44.entities.SavedPaper.list('-created_date', 10, ownerId)");
  const nextGenerationGuard = component.indexOf('controller.signal.aborted', paperFetch);
  const modelRequest = component.indexOf('base44.integrations.Core.InvokeLLM', paperFetch);
  assert.ok(nextGenerationGuard > paperFetch && nextGenerationGuard < modelRequest,
    'An account/project switch while loading saved papers must stop before sending project context to EYRA.');
  assert.match(component, /failure\?\.code === 'ENTITY_OWNER_CHANGED' \|\| failure\?\.code === 'ENTITY_OWNER_MISMATCH'/);
  assert.match(component, /Check the AI service and try again/);
  assert.match(component, /Retry today’s tasks/);
  assert.doesNotMatch(component, /requestError\.message/);
});
