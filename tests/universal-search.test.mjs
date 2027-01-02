import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeServerResults, resultHref, searchUniversalRecords, UNIVERSAL_SEARCH_TYPES, UNIVERSAL_SEARCH_SOURCES,  normalizeSearchPage, paginateSearchResults, searchSourcePage, searchWorkspaceRecords, hasSearchResultPages } from '../src/lib/universal-search-domain.mjs';
import { readFileSync } from 'node:fs';

const privateFileSearchMigration = readFileSync(new URL('../supabase/migrations/20261112200000_private_file_search.sql', import.meta.url), 'utf8');
const learningSearchMigration = readFileSync(new URL('../supabase/migrations/20261204190000_universal_learning_search.sql', import.meta.url), 'utf8');

const collections = {
  Project: [{ id: 'p1', title: 'Climate adaptation', description: 'Coastal resilience' }],
  Note: [{ id: 'n1', title: 'Interview notes', content: 'Climate adaptation evidence' }],
  SavedPaper: [{ id: 'r1', title: 'Coastal change', abstract: 'A climate adaptation study' }],
  Idea: [{ id: 'i1', title: 'Question', content: 'Unrelated topic' }],
  EyloFile: [{ id: 'f1', name: 'Climate protocol.md', description: 'Source screening workflow' }],
};

test('workspace search searches supported private records across sources', () => {
  assert.deepEqual(new Set(searchWorkspaceRecords(collections, 'climate').map(item => item.source)), new Set(['Note', 'Project', 'SavedPaper', 'EyloFile']));
  assert.deepEqual(searchWorkspaceRecords(collections, 'climate', 'Project').map(item => item.recordId), ['p1']);
  assert.deepEqual(searchWorkspaceRecords(collections, 'x'), []);
});

test('workspace search ranks exact and title matches ahead of body-only matches', () => {
  const result = searchWorkspaceRecords({ Note: [{ id: '1', title: 'Climate', content: '' }, { id: '2', title: 'Other', content: 'Climate info' }] }, 'climate');
  assert.equal(result[0].recordId, '1');
  assert.match(result[1].snippet, /Climate/);
});

test('workspace search returns safe route targets and snippets from matches', () => {
  const [result] = searchWorkspaceRecords({ Project: [{ id: 'safe-id', title: 'Coastal research', description: 'A resilience project' }] }, 'resilience');
  assert.equal(result.href, '/projects/safe-id');
  assert.match(result.snippet, /resilience/);
  const [note] = searchWorkspaceRecords({ Note: [{ id: 'note/1', title: 'Coastal field notes', content: 'Resilience observations' }] }, 'resilience');
  assert.equal(note.href, '/notes?focus=note%2F1');
});

test('workspace search paginates result sets and clamps invalid page sizes', () => {
  const items = Array.from({ length: 45 }, (_, id) => ({ id }));
  assert.deepEqual(paginateSearchResults(items, 2, 20), { items: items.slice(20, 40), total: 45, page: 2, pageSize: 20, pages: 3 });
  assert.equal(paginateSearchResults(items, 999, 0).page, 3);
  assert.equal(paginateSearchResults(items, 2, 500).pageSize, 100);
});

test('server search sends bounded page parameters and normalizes results into individual deep links', async () => {
  let call;
  const result = await searchSourcePage({
    rpc: async (...args) => { call = args; return { data: { total: 43, page: 2, page_size: 20, items: [{ id: 'note/3', title: 'Saved note', snippet: '<b>climate</b>', score: 0.42, updated_date: '2026-01-01T00:00:00Z' }] }, error: null }; },
    source: 'Note', query: ' climate ', page: 2, pageSize: 20,
  });
  assert.equal(call[0], 'search_workspace_records');
  assert.deepEqual(call[1], { p_source: 'Note', p_query: 'climate', p_page: 2, p_page_size: 20 });
  assert.deepEqual(result, {
    items: [{ id: 'Note:note/3', recordId: 'note/3', source: 'Note', sourceLabel: 'Notes', title: 'Saved note', snippet: '<b>climate</b>', updatedDate: '2026-01-01T00:00:00Z', score: 0.42, href: '/notes?focus=note%2F3' }],
    total: 43, page: 2, pageSize: 20, pages: 3,
  });
});

test('server search bounds requests and rejects invalid providers, malformed responses and errors', async () => {
  let call;
  await searchSourcePage({ rpc: async (...args) => { call = args; return { data: { total: 0, page: 10000, page_size: 50, items: [] }, error: null }; }, source: 'Project', query: 'ab', page: 10001, pageSize: 500 });
  assert.deepEqual(call[1], { p_source: 'Project', p_query: 'ab', p_page: 10000, p_page_size: 50 });
  await assert.rejects(searchSourcePage({ rpc: async () => ({ data: null, error: null }), source: 'Profile', query: 'ab' }), { code: 'SEARCH_SOURCE_INVALID' });
  await assert.rejects(searchSourcePage({ rpc: async () => ({ data: { total: 1, page: 1, page_size: 20, items: [{ title: 'missing id' }] }, error: null }), source: 'Note', query: 'ab' }), { code: 'SEARCH_RESPONSE_INVALID' });
  await assert.rejects(searchSourcePage({ rpc: async () => ({ data: null, error: { code: '42501', message: 'denied' } }), source: 'Note', query: 'ab' }), { code: '42501', message: 'denied' });
});

test('private file search uses its bounded metadata RPC and opens the exact file', async () => {
  let call;
  const result = await searchSourcePage({
    rpc: async (...args) => {
      call = args;
      return { data: { total: 1, page: 1, page_size: 20, items: [{ id: 'file/1', title: 'Climate protocol.md', snippet: 'Source screening workflow', score: 0.4, updated_date: '2026-11-12T00:00:00Z' }] }, error: null };
    },
    source: 'EyloFile', query: ' climate ', page: 1, pageSize: 20,
  });
  assert.equal(call[0], 'search_private_files');
  assert.deepEqual(call[1], { p_query: 'climate', p_page: 1, p_page_size: 20 });
  assert.equal(result.items[0].sourceLabel, 'EYLO Files');
  assert.equal(result.items[0].href, '/files?focus=file%2F1');
  assert.equal(result.total, 1);
});

test('learning courses and lessons use owner-scoped search with course deep links', async () => {
  let call;
  const result = await searchSourcePage({
    rpc: async (...args) => {
      call = args;
      return { data: { total: 1, page: 1, page_size: 20, items: [{ id: 'lesson/1', course_id: 'course/1', title: 'Field methods', snippet: 'Observation protocol', score: 0.6 }] }, error: null };
    },
    source: 'LearningLesson', query: 'field methods',
  });
  assert.equal(call[0], 'search_learning_records');
  assert.deepEqual(call[1], { p_source: 'LearningLesson', p_query: 'field methods', p_page: 1, p_page_size: 20 });
  assert.equal(result.items[0].href, '/learn?course=course%2F1&lesson=lesson%2F1');
  assert.equal(result.items[0].courseId, 'course/1');
  assert.match(learningSearchMigration, /security invoker/i);
  assert.match(learningSearchMigration, /c\.user_id = owner_id/);
  assert.match(learningSearchMigration, /l\.user_id = owner_id/);
  assert.match(learningSearchMigration, /p_page_size > 50/);
  assert.match(learningSearchMigration, /grant execute on function public\.search_learning_records\(text, text, integer, integer\) to authenticated/i);
  assert.match(learningSearchMigration, /revoke all on function public\.search_learning_records\(text, text, integer, integer\) from public, anon/i);
});

test('private file search migration enforces authenticated owner scope, bounded pages and metadata-only indexing', () => {
  assert.match(privateFileSearchMigration, /security invoker/i);
  assert.match(privateFileSearchMigration, /auth\.uid\(\)/i);
  assert.match(privateFileSearchMigration, /f\.user_id = owner_id/g);
  assert.match(privateFileSearchMigration, /p_page_size > 50/i);
  assert.match(privateFileSearchMigration, /eylo_files_private_search_idx/i);
  assert.match(privateFileSearchMigration, /coalesce\(f\.name, ''\).*coalesce\(f\.description, ''\)/i);
  assert.doesNotMatch(privateFileSearchMigration, /storage\.objects|download\(/i);
  assert.match(privateFileSearchMigration, /grant execute on function public\.search_private_files\(text, integer, integer\) to authenticated/i);
  assert.match(privateFileSearchMigration, /revoke all on function public\.search_private_files\(text, integer, integer\) from public, anon/i);
});


test('server search rejects mismatched page and page size instead of showing the wrong records', async () => {
  for (const payload of [
    { total: 25, page: 1, page_size: 20, items: [] },
    { total: 25, page: 2, page_size: 10, items: [] },
  ]) {
    await assert.rejects(searchSourcePage({ rpc: async () => ({ data: payload }), source: 'Note', query: 'climate', page: 2, pageSize: 20 }), { code: 'SEARCH_RESPONSE_INVALID' });
  }
});
test('search metadata is not coerced from null, strings or booleans', () => {
  for (const fields of [{ total: null }, { page: '1' }, { page_size: true }, { page: 10001 }, { total: '0' }]) {
    assert.throws(() => normalizeSearchPage({ total: 0, page: 1, page_size: 20, items: [], ...fields }, 'Note'), { code: 'SEARCH_RESPONSE_INVALID' });
  }
  assert.throws(() => normalizeSearchPage({ total: 0, page: 1, page_size: 20, items: [] }, 'constructor'), { code: 'SEARCH_RESPONSE_INVALID' });
});
test('duplicate IDs, impossible counts and missing lesson course links are rejected', () => {
  const item = { id: 'one', title: 'Result' };
  const page = { total: 2, page: 1, page_size: 20 };
  for (const items of [[item, item], [{ ...item, id: ' ' }], [{ ...item, id: ' one' }]]) {
    assert.throws(() => normalizeSearchPage({ ...page, items }, 'Note'), { code: 'SEARCH_RESPONSE_INVALID' });
  }
  assert.throws(() => normalizeSearchPage({ ...page, total: 0, items: [item] }, 'Note'), { code: 'SEARCH_RESPONSE_INVALID' });
  for (const course_id of [undefined, '', ' ']) {
    assert.throws(() => normalizeSearchPage({ ...page, items: [{ ...item, course_id }] }, 'LearningLesson'), { code: 'SEARCH_RESPONSE_INVALID' });
  }
});
test('page limit is capped and a stale empty page can be handled without fabricated records', () => {
  const cap = normalizeSearchPage({ total: 2000000, page: 10000, page_size: 20, items: [] }, 'Note');
  assert.equal(cap.pages, 10000);
  const stale = normalizeSearchPage({ total: 1, page: 3, page_size: 20, items: [] }, 'Note');
  assert.equal(stale.page, 3);
  assert.equal(stale.pages, 1);
  assert.deepEqual(stale.items, []);
});
test('missing or nonnumeric score stays unknown instead of becoming zero', () => {
  for (const score of [null, undefined, '0', false]) {
    const result = normalizeSearchPage({ total: 1, page: 1, page_size: 20, items: [{ id: 'x', title: 'Note', score }] }, 'Note');
    assert.equal(result.items[0].score, null);
  }
});

test('stale zero-count pages retain their recovery controls', () => {
  const sources = ['Note', 'Project'];
  const zero = normalizeSearchPage({ total: 0, page: 3, page_size: 20, items: [] }, 'Note');
  const first = normalizeSearchPage({ total: 0, page: 1, page_size: 20, items: [] }, 'Project');
  assert.equal(hasSearchResultPages({ Note: zero, Project: first }, sources), true);
  assert.equal(hasSearchResultPages({ Note: zero }, ['Project']), false);
  assert.equal(hasSearchResultPages({ Project: first }, sources), false);
  assert.equal(hasSearchResultPages({}, sources), false);
  const populated = normalizeSearchPage({ total: 1, page: 1, page_size: 20, items: [{ id: 'p1', title: 'Result' }] }, 'Project');
  assert.equal(hasSearchResultPages({ Project: populated }, sources), true);
});

test('every server search source has a place on the page, and its records join the recent ones once', () => {
  assert.deepEqual(UNIVERSAL_SEARCH_TYPES.map(item => item.source).filter(Boolean).sort(), [...UNIVERSAL_SEARCH_SOURCES].sort());
  const note = UNIVERSAL_SEARCH_TYPES.find(item => item.type === 'Note');
  const recent = searchUniversalRecords([{ record: { id: 'n1', title: 'Climate note' }, config: note }], 'climate');
  const page = (source, items) => normalizeSearchPage({ total: items.length, page: 1, page_size: 20, items }, source);
  const merged = mergeServerResults(recent, {
    Note: page('Note', [{ id: 'n1', title: 'Climate note' }, { id: 'n2', title: 'Old climate note' }]),
    EyloFile: page('EyloFile', [{ id: 'f1', title: 'climate.pdf' }]),
  });
  assert.deepEqual(merged.map(item => item.route), ['/notes?focus=n1', '/notes?focus=n2', '/files?focus=f1']);
});

test('a result opens the record, or its page filtered to the name', () => {
  const href = (type, record) => resultHref({ ...record, type, route: UNIVERSAL_SEARCH_TYPES.find(item => item.type === type).route });
  assert.equal(href('SavedPaper', { id: 'p/1', title: 'A' }), '/library?focus=p%2F1');
  assert.equal(href('Deck', { id: 'd1' }), '/flashcards?focus=d1');
  assert.equal(href('SavedResearcher', { id: 'r1', name: 'Ada Smith' }), '/researchers?q=Ada%20Smith');
  assert.equal(href('Meeting', { id: 'm1' }), '/meetings');
});
