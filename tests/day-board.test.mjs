import assert from 'node:assert/strict';
import test from 'node:test';
import { buildDay, projectSearchTerms, recentSince } from '../src/lib/home/day-board.mjs';
import { EXAMPLE_STUDIES, RESEARCH_PATH } from '../src/lib/landing-example.mjs';
import { publicWorkspaceHref } from '../src/lib/public-workspace-journey.mjs';

const now = new Date(2026, 11, 31, 9);

test('the day lists late, then today, then this week, and leaves out what is finished', () => {
  const rows = buildDay({
    tasks: [
      { id: 1, title: 'Next week', status: 'todo', due_date: '2027-01-20' },
      { id: 2, title: 'Today task', status: 'todo', due_date: '2026-12-31' },
      { id: 3, title: 'Late task', status: 'todo', due_date: '2026-12-20' },
      { id: 4, title: 'Finished', status: 'done', due_date: '2026-12-31' },
      { id: 5, title: 'No date', status: 'todo' },
    ],
    meetings: [
      { id: 6, title: 'Supervision', date: '2027-01-02', time: '11:00', status: 'planned' },
      { id: 7, title: 'Past', date: '2026-12-01', status: 'planned' },
      { id: 8, title: 'Morning', date: '2026-12-31', time: '08:30' },
    ],
  }, now);
  assert.deepEqual(rows.map(row => [row.title, row.when]), [['Late task', 'late'], ['Today task', 'today'], ['Morning', 'today'], ['Supervision', 'soon']]);
  assert.deepEqual(buildDay(undefined, now), []);
});

test('new papers are searched with the words of the question, never the whole private text', () => {
  assert.equal(projectSearchTerms({ goal: 'Does sleep improve memory consolidation in older adults?', title: 'x' }), 'sleep improve memory consolidation older adults');
  assert.equal(projectSearchTerms({ goal: 'g', title: 'Microplastics in drinking water' }), 'microplastics drinking water');
  assert.equal(projectSearchTerms({}), '');
  assert.equal(recentSince(now, 45), '2026-11-16');
});

test('the public example names original records, and every step leads to a real place', () => {
  for (const study of EXAMPLE_STUDIES) {
    assert.match(study.doi, /^10\.\d{4,}\//);
    assert.ok(study.finding.split(/\s+/).length < 15);
  }
  for (const step of RESEARCH_PATH) assert.ok(step.open ? step.to.startsWith('/discover') : publicWorkspaceHref(step.to));
});
