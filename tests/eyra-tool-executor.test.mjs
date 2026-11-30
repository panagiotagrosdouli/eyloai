import test from 'node:test';
import assert from 'node:assert/strict';
import { executeProjectTool } from '../server/eyra-tool-executor.mjs';

test('executor rejects unknown and over-privileged tool calls without network access', async () => {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error('Unexpected network call'); };
  try {
    await assert.rejects(() => executeProjectTool('projects.delete', '{}', {}), /Unsupported/);
    await assert.rejects(() => executeProjectTool('project.create', '{"title":"x"}', {}), /allowlisted/);
    await assert.rejects(() => executeProjectTool('research.search_publications', '{"query":"x"}', {}), /3–180/);
    assert.equal(calls, 0);
  } finally { globalThis.fetch = original; }
});

test('goals, habits, and time tracking tools query only the authenticated user and return bounded records', async () => {
  const original = globalThis.fetch;
  const userId = '00000000-0000-4000-8000-000000000001';
  const goalId = '00000000-0000-4000-8000-000000000002';
  const habitId = '00000000-0000-4000-8000-000000000003';
  const entryId = '00000000-0000-4000-8000-000000000004';
  const urls = [];
  globalThis.fetch = async url => {
    urls.push(new URL(url));
    if (String(url).includes('/time_entries?')) return new Response(JSON.stringify([
      { id: entryId, description: 'Read literature', project_id: goalId, life_task_id: null, started_at: '2026-11-30T08:00:00Z', ended_at: null },
    ]));
    if (String(url).includes('/life_goals?')) return new Response(JSON.stringify([
      { id: goalId, data: { title: 'Finish review', area: 'research', target_date: '2026-12-15', description: 'Draft synthesis' }, updated_date: '2026-11-30T08:00:00Z' },
    ]));
    return new Response(JSON.stringify([
      { id: habitId, data: { title: 'Daily reading', kind: 'habit', status: 'todo', due_date: '2026-11-30', frequency: 'daily' }, updated_date: '2026-11-30T08:00:00Z' },
    ]));
  };
  const identity = { supabaseUrl: 'https://example.supabase.co', publicKey: 'public', bearer: 'Bearer fixture', user: { id: userId } };
  try {
    const goals = await executeProjectTool('goals.list', '{}', identity);
    const habits = await executeProjectTool('habits.list', '{}', identity);
    const entries = await executeProjectTool('time_entries.list', '{}', identity);
    assert.equal(goals[0].target_date, '2026-12-15');
    assert.equal(habits[0].title, 'Daily reading');
    assert.equal(entries[0].running, true);
    assert.ok(urls.every(url => url.searchParams.get('user_id') === `eq.${userId}`));
    assert.equal(urls[1].searchParams.get('data->>kind'), 'eq.habit');
    assert.equal(urls[2].searchParams.get('limit'), '30');
  } finally { globalThis.fetch = original; }
});
