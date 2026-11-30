import { rowToEntity } from '../services/entity-serialization.js';
import { nextLifeTaskDate } from './life-domain.mjs';

/** Mark a task complete and materialize its next recurrence in one DB transaction. */
export async function completeLifeTaskOccurrence(client, task) {
  if (!client || typeof client.rpc !== 'function') throw new Error('Task service unavailable.');
  if (!task || typeof task.id !== 'string' || !task.id || typeof task.updated_date !== 'string' || !task.updated_date) {
    throw new Error('Task version is unavailable. Reload before completing it.');
  }
  const { data, error } = await client.rpc('complete_life_task_occurrence', {
    p_task_id: task.id,
    p_expected_updated_date: task.updated_date,
  });
  if (error) throw error;
  if (!data || data.status !== 'completed' || !data.task || data.task.id !== task.id) {
    throw new Error('The database did not confirm task completion. Reload before retrying.');
  }
  const completed = rowToEntity(data.task);
  if (completed.status !== 'done') throw new Error('The completion receipt has an invalid task status.');

  const recurring = task.recurrence && task.recurrence !== 'none';
  if (!recurring) {
    if (data.occurrence != null) throw new Error('Unexpected recurring task receipt.');
    return { task: completed, occurrence: null, replayed: data.replayed === true };
  }

  const expectedDate = nextLifeTaskDate(task.due_date, task.recurrence);
  const occurrence = rowToEntity(data.occurrence);
  const expectedParent = task.recurrence_parent_id || task.id;
  if (!occurrence || occurrence.recurrence_parent_id !== expectedParent
      || occurrence.recurrence_instance_date !== expectedDate || occurrence.due_date !== expectedDate
      || occurrence.status !== 'todo') {
    throw new Error('The database did not confirm the next recurring task. Reload before retrying.');
  }
  return { task: completed, occurrence, replayed: data.replayed === true };
}
