import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { completeLifeTaskOccurrence } from '../src/lib/life-task-completion.mjs';

const task = { id: 'task-1', updated_date: '2026-11-30T10:00:00.000Z', title: 'Read', status: 'todo', recurrence: 'daily', due_date: '2026-11-30' };
const row = (id, data) => ({ id, user_id: 'owner-1', data, created_date: '2026-11-30T10:00:00Z', updated_date: '2026-11-30T10:01:00Z' });

test('recurring completion uses one atomic RPC and validates both persisted rows', async () => {
  const calls = [];
  const result = await completeLifeTaskOccurrence({
    async rpc(name, args) {
      calls.push({ name, args });
      return { error: null, data: {
        status: 'completed', replayed: false,
        task: row('task-1', { ...task, status: 'done' }),
        occurrence: row('task-2', { ...task, status: 'todo', due_date: '2026-12-01', recurrence_parent_id: 'task-1', recurrence_instance_date: '2026-12-01' }),
      } };
    },
  }, task);
  assert.deepEqual(calls, [{ name: 'complete_life_task_occurrence', args: { p_task_id: 'task-1', p_expected_updated_date: task.updated_date } }]);
  assert.equal(result.task.status, 'done');
  assert.equal(result.occurrence.recurrence_instance_date, '2026-12-01');
});

test('completion fails closed on missing persistence receipts or provider errors', async () => {
  await assert.rejects(completeLifeTaskOccurrence({ rpc: async () => ({ data: null, error: null }) }, task), /did not confirm/);
  await assert.rejects(completeLifeTaskOccurrence({ rpc: async () => ({ data: null, error: new Error('version conflict') }) }, task), /version conflict/);
  await assert.rejects(completeLifeTaskOccurrence({ rpc: async () => ({ error: null, data: {
    status: 'completed', task: row('task-1', { ...task, status: 'done' }),
    occurrence: row('task-2', { ...task, due_date: '2026-12-02', recurrence_parent_id: 'task-1', recurrence_instance_date: '2026-12-02' }),
  } }) }, task), /next recurring task/);
});

test('Life, Study Planner and Habits use atomic recurring completion', async () => {
  for (const path of ['../src/pages/Life.jsx', '../src/pages/StudyPlanner.jsx', '../src/pages/Habits.jsx']) {
    const source = await readFile(new URL(path, import.meta.url), 'utf8');
    assert.match(source, /completeLifeTaskOccurrence\(/, path);
  }
});
