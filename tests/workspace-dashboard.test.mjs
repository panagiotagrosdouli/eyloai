import test from 'node:test';
import assert from 'node:assert/strict';
import { describeWorkspaceSourceFailures, loadWorkspaceDashboardSources, workspaceRecordHref, selectDashboardEvents } from '../src/lib/workspace-dashboard.mjs';

test('workspace dashboard failure summary names failed sections and deduplicates them', () => {
  assert.equal(
    describeWorkspaceSourceFailures(['events', 'activity', 'events']),
    'Calendar, Recent activity',
  );
});

test('workspace dashboard failure summary never exposes unknown backend details', () => {
  assert.equal(
    describeWorkspaceSourceFailures(['projects', 'permission denied: secret row 4']),
    'Recent projects, Another workspace section',
  );
  assert.equal(describeWorkspaceSourceFailures([]), '');
  assert.equal(describeWorkspaceSourceFailures(null), '');
});

test('prototype names and non-string values are treated as unknown sections', () => {
  assert.equal(
    describeWorkspaceSourceFailures(['constructor', '__proto__', null]),
    'Another workspace section, Another workspace section, Another workspace section',
  );
});


const recordId = '00000000-0000-4000-8000-000000000001';
const activityId = '00000000-0000-4000-8000-000000000002';

test('workspace links open exact actual records, not activity row IDs or unsupported focus routes', () => {
  assert.equal(workspaceRecordHref('projects', { id: recordId }), '/projects/' + recordId);
  assert.equal(workspaceRecordHref('tasks', { id: recordId, area: 'study' }), '/life?focus=' + recordId);
  for (const [type, route] of [['projects','/projects/'], ['notes','/notes?focus='], ['life_tasks','/life?focus='], ['life_goals','/life/goals?focus='], ['study_flashcard_decks','/flashcards?focus='], ['calendar_events','/calendar?focus=']]) {
    const event = { id: activityId, entity_id: recordId, entity_type: type, action: 'updated' };
    assert.equal(workspaceRecordHref('activity', event), route + recordId);
  }
  assert.equal(workspaceRecordHref('activity', { id: activityId, entity_id: recordId, entity_type: 'projects', action: 'deleted' }), '/projects');
  assert.equal(workspaceRecordHref('activity', { id: activityId, entity_type: 'notes' }), '/notes');
  assert.equal(workspaceRecordHref('activity', { entity_type: 'constructor', entity_id: recordId }), '/activity');
  assert.equal(workspaceRecordHref('notes', { id: '../login' }), '/notes');
  assert.equal(workspaceRecordHref('papers', { id: recordId }), '/library');
});

test('dashboard sources bind the captured owner/date and distinguish timeout, malformed data and genuine empty results', async () => {
  const calls = [];
  const result = await loadWorkspaceDashboardSources([
    ['projects', async (owner, today) => { calls.push([owner, today]); return [{ id: recordId }]; }],
    ['notes', async () => []],
    ['tasks', () => new Promise(() => {})],
    ['goals', async () => ({ malformed: true })],
    ['events', async () => { throw new Error('private upstream content'); }],
  ], { ownerId: recordId, today: '2026-12-09', timeoutMs: 20 });
  assert.deepEqual(calls, [[recordId, '2026-12-09']]);
  assert.deepEqual(result.data, { projects: [{ id: recordId }], notes: [] });
  assert.deepEqual(result.failed, ['tasks', 'goals', 'events']);
});

test('cancelling an obsolete dashboard stops waiting without accepting late records', async () => {
  const controller = new AbortController();
  let resolve;
  const pending = loadWorkspaceDashboardSources([['notes', () => new Promise(r => { resolve = r; })]], {
    ownerId: recordId, today: '2026-12-09', signal: controller.signal,
  });
  await Promise.resolve();
  controller.abort();
  const result = await pending;
  resolve([{ id: recordId }]);
  assert.deepEqual(result, { data: {}, failed: ['notes'] });
});

test('dashboard calendar keeps active and future events, including floating all-day dates', () => {
  const now = new Date(2026, 11, 9, 15, 0, 0);
  const event = (id, start, end, all_day = false) => ({ id, start_at: start, end_at: end, all_day });
  const result = selectDashboardEvents([
    event('past', new Date(now.getTime() - 7200000).toISOString(), new Date(now.getTime() - 1).toISOString()),
    event('ongoing', new Date(now.getTime() - 3600000).toISOString(), new Date(now.getTime() + 3600000).toISOString()),
    event('all-day', '2026-12-09T00:00:00Z', '2026-12-10T00:00:00Z', true),
    event('expired-all-day', '2026-12-08T00:00:00Z', '2026-12-09T00:00:00Z', true),
    event('future', new Date(now.getTime() + 7200000).toISOString(), new Date(now.getTime() + 10800000).toISOString()),
    event('invalid', 'bad', 'bad'),
  ], now);
  assert.deepEqual(new Set(result.map(item => item.id)), new Set(['all-day', 'ongoing', 'future']));
});
