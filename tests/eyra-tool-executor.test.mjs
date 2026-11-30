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
  const meetingId = '00000000-0000-4000-8000-000000000005';
  const notificationId = '00000000-0000-4000-8000-000000000006';
  const urls = [];
  globalThis.fetch = async url => {
    urls.push(new URL(url));
    if (String(url).includes('/time_entries?')) return new Response(JSON.stringify([
      { id: entryId, description: 'Read literature', project_id: goalId, life_task_id: null, started_at: '2026-11-30T08:00:00Z', ended_at: null },
    ]));
    if (String(url).includes('/meetings?')) return new Response(JSON.stringify([
      { id: meetingId, data: { title: 'Methods review', date: '2026-12-01', agenda: 'Review study design', participants: ['me', 'colleague'] }, created_date: '2026-11-29T10:00:00Z' },
    ]));
    if (String(url).includes('/notifications?')) return new Response(JSON.stringify([
      { id: notificationId, data: { title: 'New paper alert', description: 'One new paper matched your watchlist.', type: 'paper', priority: 'HIGH', read: false, dismissed: false }, created_date: '2026-11-30T07:00:00Z' },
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
    const meetings = await executeProjectTool('meetings.list', '{}', identity);
    const notifications = await executeProjectTool('notifications.list', '{}', identity);
    const entries = await executeProjectTool('time_entries.list', '{}', identity);
    assert.equal(goals[0].target_date, '2026-12-15');
    assert.equal(habits[0].title, 'Daily reading');
    assert.equal(meetings[0].participant_count, 2);
    assert.equal(meetings[0].agenda, 'Review study design');
    assert.equal(notifications[0].is_read, false);
    assert.equal(entries[0].running, true);
    assert.ok(urls.every(url => url.searchParams.get('user_id') === `eq.${userId}`));
    assert.equal(urls[1].searchParams.get('data->>kind'), 'eq.habit');
    assert.equal(urls[4].searchParams.get('limit'), '30');
  } finally { globalThis.fetch = original; }
});

test('team reader resolves only owned or explicitly joined teams under the caller identity', async () => {
  const original = globalThis.fetch;
  const userId = '00000000-0000-4000-8000-000000000101';
  const ownId = '00000000-0000-4000-8000-000000000102';
  const joinedId = '00000000-0000-4000-8000-000000000103';
  const otherId = '00000000-0000-4000-8000-000000000104';
  const urls = [];
  globalThis.fetch = async url => {
    const parsed = new URL(url);
    urls.push(parsed);
    if (parsed.pathname.endsWith('/eylo_teams') && parsed.searchParams.has('user_id')) {
      return new Response(JSON.stringify([
        { id: ownId, user_id: userId, name: 'My lab', created_date: '2026-11-01T00:00:00Z' },
        { id: otherId, user_id: '00000000-0000-4000-8000-000000000999', name: 'Private team' },
      ]));
    }
    if (parsed.pathname.endsWith('/eylo_team_members')) {
      return new Response(JSON.stringify([
        { team_id: joinedId, user_id: userId, role: 'member' },
        { team_id: otherId, user_id: '00000000-0000-4000-8000-000000000997', role: 'admin' },
      ]));
    }
    if (parsed.pathname.endsWith('/eylo_teams')) {
      return new Response(JSON.stringify([
        { id: joinedId, user_id: '00000000-0000-4000-8000-000000000998', name: 'Partner lab', created_date: '2026-11-02T00:00:00Z' },
        { id: otherId, user_id: '00000000-0000-4000-8000-000000000999', name: 'Private team' },
      ]));
    }
    throw new Error(`Unexpected request ${parsed.pathname}`);
  };
  const identity = { supabaseUrl: 'https://example.supabase.co', publicKey: 'public', bearer: 'Bearer fixture', user: { id: userId } };
  try {
    const records = await executeProjectTool('teams.list', '{}', identity);
    assert.deepEqual(records.map(({ id, role, name }) => ({ id, role, name })), [
      { id: ownId, role: 'owner', name: 'My lab' },
      { id: joinedId, role: 'member', name: 'Partner lab' },
    ]);
    assert.equal(urls[0].searchParams.get('user_id'), `eq.${userId}`);
    assert.equal(urls[1].searchParams.get('user_id'), `eq.${userId}`);
    assert.equal(urls[2].searchParams.get('id'), `in.(${joinedId})`);
    assert.ok(urls.every(url => url.searchParams.get('limit') === '20'));
  } finally { globalThis.fetch = original; }
});

test('memory search uses the caller-bound consent RPC and labels results as unverified user assertions', async () => {
  const original = globalThis.fetch;
  const memoryId = '00000000-0000-4000-8000-000000000201';
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url: new URL(url), options };
    return new Response(JSON.stringify([{
      id: memoryId, category: 'preference', content: 'I prefer Greek responses for research planning.',
      provenance: 'user_asserted', relevance: 0.72,
      expires_at: '2027-01-15T00:00:00Z',
    }]));
  };
  const identity = { supabaseUrl: 'https://example.supabase.co', publicKey: 'public', bearer: 'Bearer fixture', user: { id: '00000000-0000-4000-8000-000000000202' } };
  try {
    const records = await executeProjectTool('memory.search', JSON.stringify({ query: 'Greek research' }), identity);
    assert.equal(request.url.pathname, '/rest/v1/rpc/search_eyra_memory');
    assert.equal(request.options.method, 'POST');
    assert.deepEqual(JSON.parse(request.options.body), { p_query: 'Greek research', p_limit: 5 });
    assert.equal(records[0].provenance, 'user_asserted_not_verified_scientific_evidence');
    assert.equal(records[0].content, 'I prefer Greek responses for research planning.');
    await assert.rejects(() => executeProjectTool('memory.search', JSON.stringify({ query: 'x'.repeat(181) }), identity), /Invalid field/);
  } finally { globalThis.fetch = original; }
});
