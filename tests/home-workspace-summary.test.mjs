import test from 'node:test';
import assert from 'node:assert/strict';
import { buildContinueItems, countLabel, countPlanningDecisions } from '../src/lib/home/workspace-summary.mjs';
import { THREAD_STAGES, threadStageForPath } from '../src/lib/home/evidence-thread.mjs';

test('Continue merges projects, papers and searches by real activity, newest first', () => {
  const rows = buildContinueItems({
    projects: [{ id: 'p1', title: 'Old project', updated_date: '2026-01-01T10:00:00Z', status: 'active' }],
    papers: [{ id: 'a1', title: 'Newest paper', created_date: '2026-03-01T10:00:00Z' }],
    searches: [{ query: 'middle search', created_date: '2026-02-01T10:00:00Z' }],
  });
  assert.deepEqual(rows.map(row => row.type), ['Paper', 'Search', 'Project']);
});

test('Missing or invalid timestamps are kept, unordered, after dated rows', () => {
  const rows = buildContinueItems({
    projects: [{ id: 'bad', title: 'Invalid', updated_date: 'not a date' }, { id: 'none', title: 'Missing' }],
    searches: [{ query: 'dated', created_date: '2026-02-01T10:00:00Z' }],
  });
  assert.deepEqual(rows.map(row => row.title), ['dated', 'Invalid', 'Missing']);
  assert.deepEqual(rows.map(row => row.time === null), [false, true, true]);
});

test('A valid creation date is used when the update date is unusable', () => {
  const [row] = buildContinueItems({ projects: [{ id: 'x', updated_date: '', created_date: '2026-02-02T00:00:00Z' }] });
  assert.equal(row.time, Date.parse('2026-02-02T00:00:00Z'));
});

test('Every row points at its real destination with encoded identifiers', () => {
  const rows = buildContinueItems({
    projects: [{ id: 'a/b', title: 'P' }],
    papers: [{ id: 'paper 1', title: 'Q' }, { title: 'No id' }],
    searches: [{ query: 'sleep & memory' }],
  });
  assert.deepEqual(rows.map(row => row.to), [
    '/projects/a%2Fb', '/library?focus=paper%201', '/library', '/home?q=sleep%20%26%20memory',
  ]);
});

test('Repeated searches and papers collapse to the newest, and the list is bounded', () => {
  const searches = [
    { query: 'Same', created_date: '2026-01-01T00:00:00Z' },
    { query: ' same ', created_date: '2026-04-01T00:00:00Z' },
    ...Array.from({ length: 10 }, (_, index) => ({ query: `q${index}`, created_date: '2026-02-01T00:00:00Z' })),
  ];
  const papers = [{ id: '1', doi: '10.1/X', title: 'A' }, { id: '2', doi: '10.1/x', title: 'A copy' }];
  const rows = buildContinueItems({ papers, searches });
  assert.equal(rows.length, 6);
  assert.equal(rows[0].title, 'same');
  assert.equal(buildContinueItems({ papers }).length, 1);
});

test('Absent or malformed input yields an empty list, never placeholder data', () => {
  assert.deepEqual(buildContinueItems(), []);
  assert.deepEqual(buildContinueItems({ projects: null, papers: [null], searches: [{ query: '  ' }] }), []);
});

test('Counts never understate a full page and only recorded decisions are counted', () => {
  assert.equal(countLabel(3, 20), '3');
  assert.equal(countLabel(20, 20), '20+');
  assert.equal(countPlanningDecisions([{ decision_records: [{ status: 'planning' }, { status: 'decided' }] }, {}]), 1);
});

test('The thread marks research pages only and uses the six stages in order', () => {
  assert.deepEqual(THREAD_STAGES.map(stage => stage.label), ['Question', 'Sources', 'Verification', 'Project', 'Decision', 'Next action']);
  assert.equal(threadStageForPath('/library'), 'sources');
  assert.equal(threadStageForPath('/projects/abc'), 'project');
  assert.equal(threadStageForPath('/projects/abc/decisions'), 'decision');
  assert.equal(threadStageForPath('/calendar'), 'next');
  assert.equal(threadStageForPath('/settings'), null);
});
