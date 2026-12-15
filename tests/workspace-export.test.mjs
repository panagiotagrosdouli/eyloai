import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  collectWorkspaceExport, WORKSPACE_EXPORT_TABLES, assertWorkspaceExportOwner,
  MAX_WORKSPACE_EXPORT_BYTES, WorkspaceExportSizeError, fetchWorkspaceExportPage,
  OPTIONAL_WORKSPACE_EXPORT_TABLES,
} from '../src/lib/workspace-export.mjs';

const owner = '00000000-0000-4000-8000-000000000001';
function makeFetcher(dataByTable = {}) {
  const calls = [];
  return {
    calls,
    fetchPage: async (table, { offset, limit, userId }) => {
      calls.push({ table, offset, limit, userId });
      return { data: (dataByTable[table] || []).slice(offset, offset + limit), error: null };
    },
  };
}
function row(table, i, userId = owner) {
  return { id: table + '-' + i, user_id: userId, data: { title: table + ' ' + i } };
}

test('exports all user-owned collections, including records beyond the first page', async () => {
  const data = { saved_papers: [row('saved_papers', 1), row('saved_papers', 2), row('saved_papers', 3)] };
  const fetcher = makeFetcher(data);
  const result = await collectWorkspaceExport({
    userId: owner, email: 'disposable@example.invalid', fetchPage: fetcher.fetchPage, pageSize: 2,
    exportedAt: () => '2026-11-05T00:00:00Z',
  });
  assert.equal(result.collections.saved_papers.length, 3);
  assert.deepEqual(result.collections.projects, []);
  assert.equal(result.record_counts.saved_papers, 3);
  assert.equal(result.scope, 'authenticated-workspace-only');
  assert.ok(result.limitations.some(s => s.includes('Not a complete')));
  assert.deepEqual(new Set(Object.keys(result.collections)), new Set(WORKSPACE_EXPORT_TABLES));
  assert.deepEqual(fetcher.calls.filter(call => call.table === 'saved_papers').map(c => c.offset), [0, 2, 3]);
});

test('aborts on any cross-account record instead of exporting it', async () => {
  const fetcher = makeFetcher({ projects: [row('projects', 1, 'different-user')] });
  await assert.rejects(
    collectWorkspaceExport({ userId: owner, fetchPage: fetcher.fetchPage }),
    /ownership/,
  );
  assert.equal(fetcher.calls.filter(c => c.table !== 'projects').length, 0);
});

test('aborts on error or malformed response rather than generating a partial file', async () => {
  await assert.rejects(collectWorkspaceExport({
    userId: owner, fetchPage: async () => ({ error: new Error('db unavailable') }),
  }), /read failed/);
  await assert.rejects(collectWorkspaceExport({
    userId: owner, fetchPage: async () => ({ data: null }),
  }), /invalid database response/);
});

test('detects duplicate pages that could hide records', async () => {
  await assert.rejects(collectWorkspaceExport({
    userId: owner, pageSize: 2,
    fetchPage: async (table) => ({
      data: table === 'projects' ? [row('projects', 1), row('projects', 1)] : [],
    }),
  }), /unstable pagination/);
});

test('fails instead of silently truncating a full table', async () => {
  const fetcher = makeFetcher({ projects: [row('projects', 1), row('projects', 2), row('projects', 3)] });
  await assert.rejects(collectWorkspaceExport({
    userId: owner, pageSize: 2, maxRowsPerTable: 2, fetchPage: fetcher.fetchPage,
  }), /safety limit/);
});

test('rejects missing session, invalid page sizes and unscoped exports', async () => {
  await assert.rejects(collectWorkspaceExport({ userId: '', fetchPage: async () => ({ data: [] }) }), /identity/);
  await assert.rejects(collectWorkspaceExport({ userId: owner, fetchPage: null }), /fetcher/);
  await assert.rejects(collectWorkspaceExport({ userId: owner, fetchPage: async () => ({ data: [] }), pageSize: 1000 }), /page size/);
});


test('a workspace export cannot be downloaded after the browser changes user accounts', () => {
  const accountB = '00000000-0000-4000-8000-000000000002';
  assert.equal(assertWorkspaceExportOwner(owner, { id: owner }), true);
  assert.throws(() => assertWorkspaceExportOwner(owner, { id: accountB }), /account changed/);
  assert.throws(() => assertWorkspaceExportOwner(owner, null), /account changed/);
  assert.throws(() => assertWorkspaceExportOwner(owner, { id: '' }), /account changed/);
  assert.throws(() => assertWorkspaceExportOwner('', { id: owner }), /account changed/);
});

test('workspace download enforces total rows across all ten collections', async () => {
  const fetcher = makeFetcher({
    projects: [row('projects', 1), row('projects', 2)],
    ideas: [row('ideas', 1), row('ideas', 2)],
  });
  await assert.rejects(
    collectWorkspaceExport({
      userId: owner, pageSize: 2, maxTotalRows: 3,
      fetchPage: fetcher.fetchPage,
    }),
    error => error instanceof WorkspaceExportSizeError && error.code === 'WORKSPACE_EXPORT_SIZE_LIMIT',
  );
});

test('workspace download measures actual UTF-8 byte size of row contents', async () => {
  const record = row('projects', 1);
  record.data.title = '🔬'.repeat(200);
  const fetcher = makeFetcher({ projects: [record] });
  await assert.rejects(
    collectWorkspaceExport({ userId: owner, maxExportBytes: 300, fetchPage: fetcher.fetchPage }),
    error => error instanceof WorkspaceExportSizeError,
  );
});

test('workspace download limits metadata even when tables are empty', async () => {
  await assert.rejects(
    collectWorkspaceExport({
      userId: owner,
      userMetadata: { research_interests: 'x'.repeat(3000) },
      maxExportBytes: 1000,
      fetchPage: makeFetcher().fetchPage,
    }),
    error => error.code === 'WORKSPACE_EXPORT_SIZE_LIMIT',
  );
});

test('workspace download rejects invalid byte and total row ceilings', async () => {
  const fetchPage = makeFetcher().fetchPage;
  for (const options of [{ maxExportBytes: 0 }, { maxTotalRows: 0 }, { maxTotalRows: 1, pageSize: 2 }]) {
    await assert.rejects(collectWorkspaceExport({ userId: owner, fetchPage, ...options }), /safety limit/);
  }
  assert.equal(MAX_WORKSPACE_EXPORT_BYTES, 50 * 1024 * 1024);
});

test('portable workspace version3 preserves canonical notes, file versions, learning and EYRA data with explicit byte exclusions', async () => {
  const data = {
    notes: [{ ...row('notes', 1), data: { title: 'Private note', content: 'Owner material' }, version: 2 }],
    note_versions: [{ ...row('note_versions', 1), snapshot: { content: 'Earlier owner material' } }],
    eyra_messages: [{ ...row('eyra_messages', 1), role: 'assistant', content: { text: 'Owner conversation' }, sources: [] }],
    eyra_memory_preferences: [{ user_id: owner, long_term_memory_enabled: true, consented_at: '2026-12-01T10:00:00Z' }],
    eyra_memories: [{ ...row('eyra_memories', 1), category: 'preference', content: 'I prefer Greek study plans.', provenance: 'user_asserted', expires_at: '2027-03-01T00:00:00Z' }],
    eylo_file_versions: [{ ...row('eylo_file_versions', 1), storage_path: `${owner}/private-file/version.txt` }],
    learning_courses: [row('learning_courses', 1)],
    grant_applications: [row('grant_applications', 1)],
  };
  const fetcher = makeFetcher(data);
  const result = await collectWorkspaceExport({ userId: owner, fetchPage: fetcher.fetchPage });
  assert.equal(result.version, 3);
  for (const [table, rows] of Object.entries(data)) assert.deepEqual(result.collections[table], rows);
  assert.ok(result.limitations.some(value => value.includes('uploaded file bytes are not')));
  assert.ok(fetcher.calls.every(call => WORKSPACE_EXPORT_TABLES.includes(call.table)));
  assert.deepEqual(result.collections.eyra_memory_preferences, data.eyra_memory_preferences);
  assert.deepEqual(result.collections.eyra_memories, data.eyra_memories);
});
test('a foreign canonical EYRA message aborts export before any file can be emitted', async () => {
  const fetcher = makeFetcher({ eyra_messages: [{ ...row('eyra_messages', 1, 'other-owner'), content: { text: 'Private other account' } }] });
  await assert.rejects(collectWorkspaceExport({ userId: owner, fetchPage: fetcher.fetchPage }), /ownership/);
});


test('exports authored collaboration and token-audit collections, directory primary key and multiple pages', async () => {
  const tables = WORKSPACE_EXPORT_TABLES.filter(table => table.startsWith('eylo_') && !['eylo_files', 'eylo_file_versions'].includes(table));
  assert.equal(tables.length, 11);
  const data = Object.fromEntries(tables.map(table => [table, [1, 2, 3].map(i => row(table, i))]));
  data.eylo_directory = [{ user_id: owner, display_name: 'My profile', visible: false }];
  data.eylo_api_tokens[0].token_hash = 'never-export-digest';
  data.eylo_api_tokens[0].raw_token = 'never-export-credential';
  const result = await collectWorkspaceExport({userId: owner, pageSize: 2, fetchPage: makeFetcher(data).fetchPage});
  for (const table of tables) assert.equal(result.collections[table].length, data[table].length);
  assert.equal(result.collections.eylo_directory[0].id, undefined);
  assert.equal(JSON.stringify(result).includes('never-export'), false);
  assert.ok(result.limitations.some(value => value.includes('incoming invitations')));
});

test('RLS-visible foreign collaborative rows and missing directory identity abort the entire export', async () => {
  for (const table of ['eylo_teams','eylo_team_invites','eylo_connections','eylo_community_posts','eylo_peer_submissions','eylo_peer_reviews','eylo_feedback','eylo_api_tokens','eylo_api_token_events','eylo_team_members','eylo_directory']) {
    const data = {[table]: [{id: 'foreign', user_id: 'another-owner'}]};
    await assert.rejects(collectWorkspaceExport({userId: owner, fetchPage: makeFetcher(data).fetchPage}), /ownership/);
  }
  await assert.rejects(collectWorkspaceExport({userId: owner,fetchPage: makeFetcher({eylo_directory:[{id:'fake-id'}]}).fetchPage}), /ownership/);
});

test('SDK export queries pin the owner, correct primary key and credential-safe projection', async () => {
  const calls = [];
  const query = {};
  for (const method of ['from','select','eq','order','range']) query[method] = (...args) => {calls.push([method,...args]); return query;};
  for (const table of WORKSPACE_EXPORT_TABLES) {
    calls.length = 0;
    fetchWorkspaceExportPage(query, table, {userId:owner,offset:200,limit:200});
    assert.deepEqual(calls[2], ['eq','user_id',owner]);
    assert.deepEqual(calls[3], ['order', ['eylo_directory', 'eyra_memory_preferences'].includes(table) ? 'user_id':'id',{ascending:true}]);
    assert.deepEqual(calls[4], ['range',200,399]);
    if(table === 'eylo_api_tokens') assert.equal(calls[1][1].includes('token_hash'),false);
  }
  assert.throws(()=>fetchWorkspaceExportPage(query,'auth.users',{userId:owner,offset:0,limit:1}),/Unknown/);
});

test('unavailable optional schema tables are reported as missing, never as empty', async () => {
  const optional = new Set(OPTIONAL_WORKSPACE_EXPORT_TABLES);
  const response = await collectWorkspaceExport({
    userId: owner,
    fetchPage: async (table, { offset }) => optional.has(table)
      ? { data: null, error: { code: 'PGRST205', message: 'Table absent from schema cache' } }
      : { data: table === 'projects' && offset === 0 ? [row('projects', 1)] : [], error: null },
  });
  assert.equal(response.completeness, 'partial-optional-collections-unavailable');
  assert.deepEqual(response.unavailable_collections, OPTIONAL_WORKSPACE_EXPORT_TABLES);
  for (const table of optional) {
    assert.equal(response.collections[table], null, table);
    assert.equal(response.record_counts[table], null, table);
  }
  assert.equal(response.collections.projects.length, 1);
  assert.ok(response.limitations.some(value => value.includes('marked null')));
});

test('missing mandatory tables and permission or outage errors still fail closed', async () => {
  for (const [table, code] of [
    ['projects', 'PGRST205'],
    ['projects', '42P01'],
    ['eyra_messages', '42501'],
    ['eyra_messages', 'PGRST000'],
  ]) {
    await assert.rejects(collectWorkspaceExport({
      userId: owner,
      fetchPage: async requestedTable => requestedTable === table
        ? { data: null, error: { code } }
        : { data: [], error: null },
    }), /database read failed/, table + ':' + code);
  }
});

test('a missing-schema response on later pages never hides previously read records', async () => {
  await assert.rejects(collectWorkspaceExport({
    userId: owner, pageSize: 2,
    fetchPage: async (table, { offset }) => {
      if (table !== 'eyra_messages') return { data: [], error: null };
      if (offset === 0) return { data: [row(table, 1), row(table, 2)], error: null };
      return { data: null, error: { code: '42P01' } };
    },
  }), /database read failed/);
});

test('download byte budget includes indentation used by the generated JSON file', async () => {
  const fetchPage = makeFetcher().fetchPage;
  const baseline = await collectWorkspaceExport({ userId: owner, fetchPage });
  const bytes = text => new TextEncoder().encode(text).byteLength;
  const compact = bytes(JSON.stringify(baseline));
  const pretty = bytes(JSON.stringify(baseline, null, 2));
  assert.ok(pretty > compact);
  const ceiling = Math.floor((pretty + compact) / 2);
  await assert.rejects(collectWorkspaceExport({
    userId: owner, fetchPage, maxExportBytes: ceiling,
  }), error => error instanceof WorkspaceExportSizeError);
});


test('disposable PostgreSQL export probe uses each table primary key instead of assuming an id column', () => {
  const runner = readFileSync(new URL('../scripts/integration/test-local-postgres.py', import.meta.url), 'utf8');
  assert.match(runner, /pg_catalog\.pg_constraint/);
  assert.match(runner, /c\.contype = 'p'/);
  assert.match(runner, /order by %I limit 1/);
  assert.doesNotMatch(runner, /target='eylo_directory' then 'user_id' else 'id'/);
});

test('cancelled workspace exports stop before further reads or file generation', async () => {
  const controller = new AbortController();
  let calls = 0;
  controller.abort(new Error('Export cancelled'));
  await assert.rejects(collectWorkspaceExport({ userId: owner, signal: controller.signal, fetchPage: async () => { calls++; return {data:[]}; } }), /Export cancelled/);
  assert.equal(calls, 0);
  const during = new AbortController();
  await assert.rejects(collectWorkspaceExport({ userId: owner, signal: during.signal, pageSize: 1,
    fetchPage: async (table, page) => {
      calls++;
      assert.equal(page.signal, during.signal);
      during.abort(new Error('Export cancelled during read'));
      return {data:[row(table,1)]};
    },
  }), /Export cancelled during read/);
  assert.equal(calls, 1);
});

test('the safety ceiling probe is also cancellable and does not emit a completed export', async () => {
  const controller = new AbortController();
  const offsets = [];
  await assert.rejects(collectWorkspaceExport({userId:owner, pageSize:1,maxRowsPerTable:1,signal:controller.signal,
    fetchPage: async (table,page) => {
      offsets.push(page.offset);
      if (page.offset === 0) return {data:[row(table,1)]};
      controller.abort(new Error('Export cancelled at ceiling'));
      return {data:[]};
    }
  }), /Export cancelled at ceiling/);
  assert.deepEqual(offsets,[0,1]);
});

test('SDK export queries forward the abort signal and skip pre-cancelled requests', () => {
  const calls = [];
  const query = {};
  for (const method of ['from','select','eq','order','range','abortSignal']) query[method] = (...args) => {calls.push([method,...args]); return query;};
  const controller = new AbortController();
  fetchWorkspaceExportPage(query,'projects',{userId:owner,offset:0,limit:10,signal:controller.signal});
  assert.deepEqual(calls.at(-1),['abortSignal',controller.signal]);
  controller.abort(new Error('Export cancelled'));
  const count = calls.length;
  assert.throws(() => fetchWorkspaceExportPage(query,'projects',{userId:owner,offset:0,limit:10,signal:controller.signal}),/Export cancelled/);
  assert.equal(calls.length,count);
});

test('export collector rejects foreign or malformed profiles before any collection reads', async () => {
  let reads = 0;
  const fetchPage = async () => { reads++; return { data: [] }; };
  for (const profile of [{ user_id: 'foreign' }, {}, [], false]) {
    await assert.rejects(collectWorkspaceExport({ userId: owner, profile, fetchPage }), /profile ownership/);
  }
  assert.equal(reads, 0);
  const profile = { user_id: owner, data: { display_name: 'Fixture' } };
  const result = await collectWorkspaceExport({ userId: owner, profile, fetchPage });
  assert.deepEqual(result.profile, profile);
  assert.equal(reads, WORKSPACE_EXPORT_TABLES.length);
});

test('cancellation during final export assembly prevents returning a download payload', async () => {
  const controller = new AbortController();
  await assert.rejects(collectWorkspaceExport({
    userId: owner, signal: controller.signal, fetchPage: async () => ({ data: [] }),
    exportedAt: () => { controller.abort(new Error('Cancelled during assembly')); return '2026-12-13T00:00:00Z'; },
  }), /Cancelled during assembly/);
});

test('server row caps below the requested page size do not silently omit records', async () => {
  const records = Array.from({length: 7}, (_, i) => row('projects', i));
  const offsets = [];
  const result = await collectWorkspaceExport({
    userId: owner, pageSize: 5,
    fetchPage: async (table, {offset, limit}) => {
      if (table !== 'projects') return {data:[]};
      offsets.push(offset);
      return {data:records.slice(offset, offset + Math.min(limit, 2))};
    },
  });
  assert.deepEqual(result.collections.projects, records);
  assert.deepEqual(offsets, [0,2,4,6,7]);
  assert.equal(result.record_counts.projects,7);
});
test('a short page at a non-multiple row ceiling probes the exact next unread row', async () => {
  const records = Array.from({length: 5}, (_, i) => row('projects', i));
  const calls = [];
  const result = await collectWorkspaceExport({
    userId:owner, pageSize:3, maxRowsPerTable:5,
    fetchPage:async (table,{offset,limit}) => {
      if(table !== 'projects') return {data:[]};
      calls.push([offset,limit]);
      return {data:records.slice(offset,offset+Math.min(limit,2))};
    },
  });
  assert.deepEqual(result.collections.projects,records);
  assert.deepEqual(calls,[[0,3],[2,3],[4,1],[5,1]]);
  records.push(row('projects',5));
  await assert.rejects(collectWorkspaceExport({userId:owner,pageSize:3,maxRowsPerTable:5,fetchPage:makeFetcher({projects:records}).fetchPage}), /safety limit/);
});
test('a read failure after a short page aborts rather than emitting a misleading export', async () => {
  for (const code of ['42P01','42501','PGRST000']) {
    await assert.rejects(collectWorkspaceExport({userId:owner,pageSize:5,
      fetchPage:async(table,{offset}) => table !== 'eyra_messages' ? {data:[]} :
        offset === 0 ? {data:[row(table,1)]} : {data:null,error:{code}},
    }), /database read failed/);
  }
});
test('pages larger than the remaining per-table budget and blank identifiers are rejected', async () => {
  await assert.rejects(collectWorkspaceExport({userId:owner,pageSize:3,maxRowsPerTable:4,
    fetchPage:async(table,{offset})=>({data:table!=='projects'?[]:offset===0?[row(table,1),row(table,2),row(table,3)]:[row(table,4),row(table,5)]}),
  }), /unexpected page length/);
  await assert.rejects(collectWorkspaceExport({userId:owner,fetchPage:makeFetcher({projects:[{id:'  ',user_id:owner}]}).fetchPage}),/identifier validation/);
});
