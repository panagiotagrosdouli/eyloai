import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  canRecordHabitOccurrence, createOrGetLifeTaskOccurrence, habitOccurrenceState, isOverdueLifeTask, lifeGoalProgress, nextLifeTaskDate, normalizeLifeGoal, normalizeLifeTask, sortLifeTasks, summarizeHabits,
} from '../src/lib/life-domain.mjs';

const migration = readFileSync(new URL('../supabase/migrations/20261112161818_eylo_life_tasks.sql', import.meta.url), 'utf8');
const repository = readFileSync(new URL('../src/services/supabase-entities.js', import.meta.url), 'utf8');
const page = readFileSync(new URL('../src/pages/Life.jsx', import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
const layout = readFileSync(new URL('../src/components/layout/AppLayout.jsx', import.meta.url), 'utf8');
const goalMigration = readFileSync(new URL('../supabase/migrations/20261112163010_eylo_life_goals_milestones.sql', import.meta.url), 'utf8');
const goalsPage = readFileSync(new URL('../src/pages/LifeGoals.jsx', import.meta.url), 'utf8');
const studyPage = readFileSync(new URL('../src/pages/StudyPlanner.jsx', import.meta.url), 'utf8');
const habitsPage = readFileSync(new URL('../src/pages/Habits.jsx', import.meta.url), 'utf8');

test('Life task normalization validates fields and preserves allowed states', () => {
  assert.deepEqual(normalizeLifeTask({
    title: '  Submit paper  ', description: 'Final review', status: 'in_progress', priority: 'urgent', recurrence: 'weekly', area: 'study', kind: 'exam', course: 'Research Methods', syllabus_item: 'Unit 3', due_date: '2026-12-03', project_id: '',
  }), {
    title: 'Submit paper', description: 'Final review', status: 'in_progress', priority: 'urgent', recurrence: 'weekly', area: 'study', kind: 'exam', course: 'Research Methods', syllabus_item: 'Unit 3', due_date: '2026-12-03', project_id: null,
  });
  assert.throws(() => normalizeLifeTask({ title: ' ' }), error => error.code === 'LIFE_TASK_VALIDATION');
  assert.throws(() => normalizeLifeTask({ title: 'x'.repeat(161) }), error => error.code === 'LIFE_TASK_VALIDATION');
  assert.throws(() => normalizeLifeTask({ title: 'Valid', due_date: '2026-02-31' }), error => error.code === 'LIFE_TASK_VALIDATION');
  assert.throws(() => normalizeLifeTask({ title: 'Valid', due_date: 'yesterday' }), error => error.code === 'LIFE_TASK_VALIDATION');
  assert.throws(() => normalizeLifeTask({ title: 'Valid', recurrence: 'monthly' }), error => error.code === 'LIFE_TASK_VALIDATION');
  assert.throws(() => normalizeLifeTask({ title: 'Valid habit', kind: 'habit', recurrence: 'none', due_date: '2026-12-03' }), error => error.code === 'LIFE_TASK_VALIDATION');
});

test('overdue excludes completed tasks and task ordering prioritizes due date and urgency', () => {
  assert.equal(isOverdueLifeTask({ status: 'todo', due_date: '2026-11-11' }, '2026-11-12'), true);
  assert.equal(isOverdueLifeTask({ status: 'done', due_date: '2026-11-11' }, '2026-11-12'), false);
  const sorted = sortLifeTasks([
    { id: 'later', title: 'Later', status: 'todo', priority: 'urgent', due_date: '2026-12-01' },
    { id: 'normal', title: 'Normal', status: 'todo', priority: 'normal', due_date: '2026-11-15' },
    { id: 'urgent', title: 'Urgent', status: 'todo', priority: 'urgent', due_date: '2026-11-15' },
  ]);
  assert.deepEqual(sorted.map(task => task.id), ['urgent', 'normal', 'later']);
});

test('recurring tasks calculate daily, weekly and month-end dates without overflow', () => {
  assert.equal(nextLifeTaskDate('2026-11-12', 'daily'), '2026-11-13');
  assert.equal(nextLifeTaskDate('2026-11-12', 'weekly'), '2026-11-19');
  assert.equal(nextLifeTaskDate('2026-01-31', 'monthly'), '2026-02-28');
  assert.equal(nextLifeTaskDate('2028-01-31', 'monthly'), '2028-02-29');
});

test('recurring occurrence creation is owner scoped and recovers from a concurrent unique insert', async () => {
  const winner = { id: 'winner', recurrence_parent_id: 'parent', recurrence_instance_date: '2026-11-13' };
  const calls = [];
  const repository = {
    async filter(filters, sort, limit, ownerId) {
      calls.push(['filter', filters, sort, limit, ownerId]);
      return calls.filter(call => call[0] === 'filter').length === 1 ? [] : [winner];
    },
    async create(payload, ownerId) {
      calls.push(['create', payload, ownerId]);
      throw Object.assign(new Error('duplicate key'), { code: '23505' });
    },
  };
  const result = await createOrGetLifeTaskOccurrence({
    repository, ownerId: 'owner', parentId: 'parent', dueDate: '2026-11-13',
    payload: { title: 'Read', status: 'todo' }, isCurrentOwner: id => id === 'owner',
  });
  assert.equal(result, winner);
  assert.deepEqual(calls[0], ['filter', { recurrence_parent_id: 'parent', recurrence_instance_date: '2026-11-13' }, '-created_date', 1, 'owner']);
  assert.equal(calls[1][0], 'create');
  assert.equal(calls[1][1].due_date, '2026-11-13');
  assert.equal(calls[1][1].recurrence_parent_id, 'parent');
  assert.equal(calls[1][2], 'owner');
  assert.equal(calls[2][4], 'owner');
});

test('recurring occurrence creation stops on owner change and propagates non-unique failures', async () => {
  let creates = 0;
  const repository = {
    async filter(_filters, _sort, _limit, ownerId) {
      assert.equal(ownerId, 'owner');
      return [];
    },
    async create(_payload, ownerId) {
      assert.equal(ownerId, 'owner');
      creates += 1;
      throw Object.assign(new Error('network unavailable'), { code: 'NETWORK_ERROR' });
    },
  };
  await assert.rejects(createOrGetLifeTaskOccurrence({
    repository, ownerId: 'owner', parentId: 'parent', dueDate: '2026-11-13', payload: { title: 'Read' },
    isCurrentOwner: () => false,
  }), error => error.code === 'ENTITY_OWNER_CHANGED');
  assert.equal(creates, 0);
  await assert.rejects(createOrGetLifeTaskOccurrence({
    repository, ownerId: 'owner', parentId: 'parent', dueDate: '2026-11-13', payload: { title: 'Read' },
  }), error => error.code === 'NETWORK_ERROR');
  assert.equal(creates, 1);
});

test('habit streaks derive from consecutive saved check-in dates', () => {
  const habits = summarizeHabits([
    { id: 'daily', kind: 'habit', title: 'Read', recurrence: 'daily', due_date: '2026-11-11', status: 'done' },
    { id: 'daily-next', recurrence_parent_id: 'daily', kind: 'habit', title: 'Read', recurrence: 'daily', due_date: '2026-11-12', status: 'done' },
    { id: 'daily-future', recurrence_parent_id: 'daily', kind: 'habit', title: 'Read', recurrence: 'daily', due_date: '2026-11-13', status: 'todo' },
    { id: 'weekly-1', kind: 'habit', title: 'Review', recurrence: 'weekly', due_date: '2026-10-29', status: 'done' },
    { id: 'weekly-2', recurrence_parent_id: 'weekly-1', kind: 'habit', title: 'Review', recurrence: 'weekly', due_date: '2026-11-05', status: 'done' },
    { id: 'weekly-3', recurrence_parent_id: 'weekly-1', kind: 'habit', title: 'Review', recurrence: 'weekly', due_date: '2026-11-12', status: 'todo' },
  ], '2026-11-12');
  assert.deepEqual(habits.map(habit => [habit.title, habit.currentStreak, habit.completedCount]), [
    ['Review', 2, 2], ['Read', 2, 2],
  ]);
});

test('goal milestones are validated and progress reflects completed milestones only', () => {
  const goal = normalizeLifeGoal({
    title: 'Complete pilot', status: 'active', target_date: '2027-03-15', milestones: [
      { id: '0f034b46-27ef-4c43-9873-678ed7264e45', title: 'Finish protocol', complete: true },
      { id: '4b1a5ff4-718d-43d2-9015-2b3e6b39a55d', title: 'Recruit participants', complete: false, due_date: '2027-02-01' },
    ],
  });
  assert.equal(lifeGoalProgress(goal), 50);
  assert.equal(lifeGoalProgress({ milestones: [] }), 0);
  assert.throws(() => normalizeLifeGoal({ title: ' ', milestones: [] }), error => error.code === 'LIFE_GOAL_VALIDATION');
  assert.throws(() => normalizeLifeGoal({ title: 'Goal', milestones: [{ id: 'bad', title: 'Step' }] }), error => error.code === 'LIFE_GOAL_VALIDATION');
  assert.throws(() => normalizeLifeGoal({ title: 'Goal', milestones: [
    { id: '0f034b46-27ef-4c43-9873-678ed7264e45', title: 'Step', complete: 'yes' },
  ] }), error => error.code === 'LIFE_GOAL_VALIDATION');
});

test('Life task data is private, owner validated and linked only to owned projects', () => {
  assert.match(migration, /alter table public\.life_tasks enable row level security/i);
  assert.match(migration, /\(select auth\.uid\(\)\) is distinct from new\.user_id/i);
  assert.match(migration, /p\.id = project_text::uuid and p\.user_id = new\.user_id/i);
  assert.match(migration, /create trigger projects_unlink_deleted_life_tasks after delete on public\.projects/i);
  assert.match(migration, /grant select, insert, update, delete on public\.life_tasks to authenticated/i);
  assert.match(migration, /life_tasks_recurrence_instance_idx/i);
  assert.match(migration, /recurring tasks require a due date/i);
  assert.match(migration, /life_tasks_area check/i);
  assert.match(migration, /life_tasks_kind check/i);
  assert.match(migration, /'exam', 'habit'/i);
  assert.match(repository, /LifeTask: \{ table: 'life_tasks' \}/);
});

test('goal and milestone persistence is owner scoped and validates bounded milestone data', () => {
  assert.match(goalMigration, /alter table public\.life_goals enable row level security/i);
  assert.match(goalMigration, /\(select auth\.uid\(\)\) is distinct from new\.user_id/i);
  assert.match(goalMigration, /jsonb_array_length\(new\.data -> 'milestones'\) > 50/i);
  assert.match(goalMigration, /p\.id = project_text::uuid and p\.user_id = new\.user_id/i);
  assert.match(repository, /LifeGoal: \{ table: 'life_goals' \}/);
  assert.match(goalsPage, /base44\.entities\.LifeGoal\.create/);
  assert.match(goalsPage, /base44\.entities\.LifeGoal\.updateIfUnchanged/);
  assert.match(goalsPage, /base44\.entities\.LifeGoal\.delete/);
  assert.match(goalsPage, /Progress is calculated from completed milestones/);
  assert.match(goalsPage, /ownerRef\.current = user\?\.id \|\| null/);
});

test('Life workspace supports real saved CRUD, status updates and protected navigation', () => {
  assert.match(page, /base44\.entities\.LifeTask\.create/);
  assert.match(page, /base44\.entities\.LifeTask\.updateIfUnchanged/);
  assert.match(page, /base44\.entities\.LifeTask\.delete/);
  assert.match(page, /cycleStatus/);
  assert.match(page, /nextLifeTaskDate/);
  assert.match(page, /Repeat/);
  assert.match(page, /Project link/);
  assert.match(page, /ownerRef\.current = user\?\.id \|\| null/);
  assert.match(app, /path="\/life" element=\{<Life \/>\}/);
  assert.match(app, /path="\/life\/goals" element=\{<LifeGoals \/>\}/);
  assert.match(app, /path="\/study-planner" element=\{<StudyPlanner \/>\}/);
  assert.match(app, /path="\/habits" element=\{<Habits \/>\}/);
  assert.match(layout, /path: '\/life'/);
  assert.match(layout, /path: '\/life\/goals'/);
  assert.match(layout, /path: '\/study-planner'/);
  assert.match(layout, /path: '\/habits'/);
  assert.match(studyPage, /LifeTask\.filter\(\{ area: 'study' \}/);
  assert.match(studyPage, /LifeTask\.filter\(\{ area: 'study' \}, '-updated_date', 1000, ownerId\)/);
  assert.match(studyPage, /kind === 'exam'/);
  assert.match(studyPage, /Course or subject/);
  assert.match(studyPage, /base44\.entities\.LifeTask\.create/);
  assert.match(studyPage, /base44\.entities\.LifeTask\.delete\(selected\.id, ownerId\)/);
  assert.match(studyPage, /Delete item/);
  assert.match(habitsPage, /LifeTask\.filter\(\{ kind: 'habit' \}/);
  assert.match(habitsPage, /summarizeHabits/);
  assert.match(habitsPage, /currentStreak/);
  assert.match(habitsPage, /base44\.entities\.LifeTask\.updateIfUnchanged/);
});


test('habit history distinguishes scheduled, overdue and recorded occurrences without future completions', () => {
  const today = '2026-11-15';
  assert.equal(habitOccurrenceState({ due_date: today, status: 'todo' }, today), 'due');
  assert.equal(habitOccurrenceState({ due_date: '2026-11-14', status: 'todo' }, today), 'overdue');
  assert.equal(habitOccurrenceState({ due_date: '2026-11-16', status: 'todo' }, today), 'scheduled');
  assert.equal(habitOccurrenceState({ due_date: '2026-11-16', status: 'done' }, today), 'future_recorded');
  assert.equal(habitOccurrenceState({ due_date: '2026-02-30', status: 'done' }, today), 'invalid');
  assert.equal(canRecordHabitOccurrence({ due_date: '2026-11-16', status: 'todo' }, today), false);
  assert.equal(canRecordHabitOccurrence({ due_date: '2026-11-16', status: 'done' }, today), false);
  assert.equal(canRecordHabitOccurrence({ due_date: today, status: 'todo' }, today), true);
  const tasks = [
    { id: 'root', kind: 'habit', title: 'Read', recurrence: 'daily', due_date: '2026-11-14', status: 'done' },
    { id: 'today', recurrence_parent_id: 'root', kind: 'habit', recurrence: 'daily', due_date: today, status: 'done' },
    { id: 'future', recurrence_parent_id: 'root', kind: 'habit', recurrence: 'daily', due_date: '2026-11-16', status: 'done' },
  ];
  const habit = summarizeHabits(tasks, today)[0];
  assert.equal(habit.occurrences.length, 3, 'future-dated saved records remain visible for review');
  assert.deepEqual(habit.completedDates, ['2026-11-14', '2026-11-15']);
  assert.equal(habit.completedCount, 2);
  assert.equal(habit.currentStreak, 2);
  assert.equal(summarizeHabits(tasks, '2026-11-16')[0].completedCount, 3);
});
