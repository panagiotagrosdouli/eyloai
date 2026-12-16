import test from 'node:test';
import assert from 'node:assert/strict';
import { describeWorkspaceSourceFailures, loadWorkspaceDashboardSources, workspaceRecordHref, selectDashboardEvents, selectDashboardTasks, buildDashboardFocus } from '../src/lib/workspace-dashboard.mjs';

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
  assert.equal(workspaceRecordHref('papers', { id: recordId }), '/library?focus=' + recordId);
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

test('daily focus ranks saved task priority, then in-progress status, and excludes other dates and completed work', () => {
  const today = '2026-12-14';
  const task = (id, priority, status = 'todo', due_date = today) => ({ id, priority, status, due_date });
  const input = [task('a', 'low'), task('b', 'high'), task('c', 'urgent'), task('d', 'high', 'in_progress'),
    task('e', 'urgent', 'done'), task('f', 'urgent', 'todo', '2026-12-15'), { ...task('g', 'urgent'), completed: true },
    task('h', 'constructor'), null];
  assert.deepEqual(selectDashboardTasks(input, today).map(t => t.id), ['c','d','b','h','a']);
  assert.equal(input[0].id, 'a');
});
test('focus suggestions use exact saved task, event and active project routes', () => {
  const today = '2026-12-14';
  const now = new Date(2026, 11, 14, 12);
  const data = {
    tasks: [{ id: recordId, title: 'Review methods', due_date: today, priority: 'urgent' }],
    events: [{ id: activityId, title: 'Lab meeting', start_at: new Date(now.getTime() + 1000).toISOString(), end_at: new Date(now.getTime() + 3600000).toISOString() }],
    projects: [{ id: activityId, status: 'completed' }, { id: recordId, title: 'Research project', status: 'active' }],
  };
  const focus = buildDashboardFocus(data, [], today, now);
  assert.equal(focus.incomplete, false);
  assert.deepEqual(focus.items.map(item => item.href), ['/life?focus=' + recordId, '/calendar?focus=' + activityId, '/projects/' + recordId]);
  assert.match(focus.items[0].detail, /urgent priority/);
});
test('focus never represents failed sources as successful or invents records', () => {
  const today = '2026-12-14';
  const focus = buildDashboardFocus({ tasks: [{ id: recordId, title: 'Hidden stale item', due_date: today }], projects: [] }, ['tasks'], today);
  assert.deepEqual(focus, { items: [], incomplete: true });
  assert.deepEqual(buildDashboardFocus({tasks: [], events: [], projects: []}, [], today), {items: [], incomplete: false});
});
test('focus is bounded to two tasks and one project even with many loaded records', () => {
  const today = '2026-12-14';
  const data = { tasks: Array.from({length: 9}, (_, i) => ({id: String(i), due_date: today})), events: [],
    projects: [{id: recordId, status:'planning'}, {id: activityId, status:'active'}] };
  assert.equal(buildDashboardFocus(data, [], today).items.length, 3);
});


test('dashboard opens the exact saved publication and does not coerce malformed identifiers', () => {
  assert.equal(workspaceRecordHref('activity', { entity_type: 'saved_papers', entity_id: recordId, action: 'updated' }), '/library?focus=' + recordId);
  assert.equal(workspaceRecordHref('activity', { entity_type: 'saved_papers', entity_id: recordId, action: 'deleted' }), '/library');
  for (const id of [null, '', '../login', [recordId], { id: recordId }]) {
    assert.equal(workspaceRecordHref('papers', { id }), '/library');
    assert.equal(workspaceRecordHref('goals', { id }), '/life/goals');
  }
});
