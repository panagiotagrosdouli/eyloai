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

test('new EYRA productivity reads stay owner scoped and return only bounded fields', async () => {
  const original = globalThis.fetch;
  const ownerId = '10000000-0000-4000-8000-000000000001';
  const calls = [];
  globalThis.fetch = async input => {
    const url = new URL(String(input));
    calls.push(url);
    if (url.pathname.endsWith('/time_entries')) {
      return Response.json([{
        id: '20000000-0000-4000-8000-000000000001', project_id: null, life_task_id: null,
        description: 'Research session', started_at: '2026-12-01T10:00:00Z', ended_at: null,
        user_id: ownerId,
      }]);
    }
    const kind = url.pathname.endsWith('/life_goals') ? 'goal'
      : url.pathname.endsWith('/life_tasks') ? 'habit'
        : url.pathname.endsWith('/meetings') ? 'meeting' : 'notification';
    return Response.json([{
      id: '30000000-0000-4000-8000-000000000001', user_id: ownerId,
      created_date: '2026-12-01T10:00:00Z', updated_date: '2026-12-01T10:00:00Z',
      data: {
        title: `My ${kind}`, name: `My ${kind}`, kind: kind === 'habit' ? 'habit' : undefined,
        description: 'Private bounded description', due_date: '2026-12-31', target_date: '2026-12-31',
        area: 'study', participants: ['private person'], agenda: 'private agenda', read: false,
        dismissed: false, secret_field: 'must not escape',
      },
    }]);
  };
  const identity = {
    supabaseUrl: 'https://example.supabase.co', publicKey: 'public', bearer: 'Bearer test',
    user: { id: ownerId },
  };
  try {
    for (const [tool, table] of [
      ['goals.list', 'life_goals'], ['habits.list', 'life_tasks'],
      ['meetings.list', 'meetings'], ['notifications.list', 'notifications'],
    ]) {
      const rows = await executeProjectTool(tool, '{}', identity);
      assert.equal(rows.length, 1);
      assert.equal(rows[0].title, `My ${tool.split('.')[0] === 'goals' ? 'goal' : tool.split('.')[0] === 'habits' ? 'habit' : tool.split('.')[0] === 'meetings' ? 'meeting' : 'notification'}`);
      assert.equal('secret_field' in rows[0], false);
      if (tool === 'meetings.list') {
        assert.equal(rows[0].agenda, 'private agenda');
        assert.equal(rows[0].participant_count, 1);
        assert.equal(Object.hasOwn(rows[0], 'participants'), false);
      }
      if (tool === 'notifications.list') {
        assert.equal(rows[0].is_read, false);
        assert.equal(rows[0].dismissed, false);
      }
      const request = calls.at(-1);
      assert.ok(request.pathname.endsWith('/' + table));
      assert.equal(request.searchParams.get('user_id'), `eq.${ownerId}`);
    }
    const timeEntries = await executeProjectTool('time.list_entries', '{}', identity);
    assert.equal(timeEntries[0].running, true);
    assert.equal(calls.at(-1).searchParams.get('user_id'), `eq.${ownerId}`);
  } finally { globalThis.fetch = original; }
});

test('EYRA team listing returns only teams backed by the authenticated user’s ownership or membership', async () => {
  const original = globalThis.fetch;
  const ownerId = '10000000-0000-4000-8000-000000000001';
  const ownedId = '20000000-0000-4000-8000-000000000001';
  const memberId = '30000000-0000-4000-8000-000000000001';
  const calls = [];
  globalThis.fetch = async input => {
    const url = new URL(String(input));
    calls.push(url);
    if (url.pathname.endsWith('/eylo_team_members')) return Response.json([
      { team_id: memberId, user_id: ownerId, role: 'member' },
      { team_id: '40000000-0000-4000-8000-000000000001', user_id: '50000000-0000-4000-8000-000000000001', role: 'admin' },
    ]);
    if (url.searchParams.has('user_id')) return Response.json([
      { id: ownedId, user_id: ownerId, name: 'Owned team', created_date: '2026-12-01' },
    ]);
    return Response.json([
      { id: memberId, name: 'Member team', created_date: '2026-12-01' },
      { id: '40000000-0000-4000-8000-000000000001', name: 'Foreign team', created_date: '2026-12-01' },
    ]);
  };
  try {
    const rows = await executeProjectTool('teams.list', '{}', {
      supabaseUrl: 'https://example.supabase.co', publicKey: 'public', bearer: 'Bearer test',
      user: { id: ownerId },
    });
    assert.deepEqual(rows.map(row => [row.id, row.name, row.role]), [
      [ownedId, 'Owned team', 'owner'], [memberId, 'Member team', 'member'],
    ]);
    assert.ok(calls.every(url => url.searchParams.get('user_id') === `eq.${ownerId}` || url.searchParams.has('id')));
    assert.ok(rows.every(row => !Object.hasOwn(row, 'user_id')));
  } finally { globalThis.fetch = original; }
});

test('memory search uses the authenticated RPC and labels results as user assertions', async () => {
  const original = globalThis.fetch;
  const ownerId = '10000000-0000-4000-8000-000000000001';
  let request;
  globalThis.fetch = async (input, options) => {
    request = { url: new URL(String(input)), options };
    return Response.json([{
      id: '20000000-0000-4000-8000-000000000001', category: 'preference',
      content: 'I prefer answers in Greek.', provenance: 'user_asserted',
      relevance: 0.8, expires_at: '2027-03-01T00:00:00.000Z',
    }]);
  };
  try {
    const result = await executeProjectTool('memory.search', '{"query":"Greek answers"}', {
      supabaseUrl: 'https://example.supabase.co', publicKey: 'public', bearer: 'Bearer user-jwt',
      user: { id: ownerId },
    });
    assert.equal(request.url.pathname, '/rest/v1/rpc/search_eyra_memory');
    assert.deepEqual(JSON.parse(request.options.body), { p_query: 'Greek answers', p_limit: 5 });
    assert.equal(request.options.headers.authorization, 'Bearer user-jwt');
    assert.equal(result[0].provenance, 'user_asserted_not_verified_scientific_evidence');
    const multilingualQuery = 'robotics OR ρομποτική OR Robotik';
    await executeProjectTool('memory.search', JSON.stringify({ query: multilingualQuery }), {
      supabaseUrl: 'https://example.supabase.co', publicKey: 'public', bearer: 'Bearer user-jwt',
      user: { id: ownerId },
    });
    assert.deepEqual(JSON.parse(request.options.body), { p_query: multilingualQuery, p_limit: 5 });
    assert.equal(request.options.headers.authorization, 'Bearer user-jwt');
    await assert.rejects(() => executeProjectTool('memory.search', '{"query":"x"}', {
      supabaseUrl: 'https://example.supabase.co', publicKey: 'public', bearer: 'Bearer user-jwt',
      user: { id: ownerId },
    }), /2–200/);
  } finally { globalThis.fetch = original; }
});
