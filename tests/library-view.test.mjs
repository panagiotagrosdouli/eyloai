import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadLibraryCollectionPage, loadLibraryView } from '../src/lib/library-view.mjs';

function fixture() {
  const calls = [];
  const entities = {};
  for (const name of ['Project', 'SavedPaper', 'SavedResearcher', 'SavedOpportunity']) {
    entities[name] = Object.fromEntries(['get', 'list', 'filter', 'listPage', 'filterPage'].map(method => [method, async (...args) => {
      calls.push({ name, method, args });
      if (method === 'get') return { id: args[0], title: name + ' exact target', project_id: 'project-b' };
      if (method === 'listPage' || method === 'filterPage') {
        const isScoped = method === 'filterPage';
        return { items: [{ id: name + (isScoped ? '-b' : '-recent'), ...(isScoped ? { project_id: args[0].project_id } : {}) }], hasMore: true };
      }
      return method === 'filter' ? [{ id: name + '-b', project_id: args[0].project_id }] : [{ id: name + '-recent' }];
    }]));
  }
  return { calls, entities };
}

test('scoped Library verifies the exact project and pages each collection after project filtering', async () => {
  const { calls, entities } = fixture();
  const result = await loadLibraryView({ entities, ownerId: 'owner-a', projectId: 'project-b' });
  assert.deepEqual(calls[0], { name: 'Project', method: 'get', args: ['project-b', 'owner-a'] });
  assert.equal(calls.filter(call => call.method === 'filterPage').length, 3);
  for (const call of calls.filter(call => call.method === 'filterPage')) assert.deepEqual(call.args, [{ project_id: 'project-b' }, '-created_date', 100, 0, 'owner-a']);
  assert.deepEqual(result.papers.map(row => row.id), ['SavedPaper-b']);
  assert.deepEqual(result.hasMore, { papers: true, researchers: true, opportunities: true });
  assert.equal(result.projects[0].id, 'project-b', 'An explicit project outside recent1000 stays selectable');
  assert.deepEqual(result.failedCollections, []);
});

test('an exact paper outside recent1000 is loaded directly rather than substituted with recent papers', async () => {
  const { calls, entities } = fixture();
  const result = await loadLibraryView({ entities, ownerId: 'owner-a', paperId: 'older-paper' });
  assert.deepEqual(result.papers.map(row => row.id), ['older-paper']);
  assert.deepEqual(calls.find(call => call.name === 'SavedPaper'), { name: 'SavedPaper', method: 'get', args: ['older-paper', 'owner-a'] });
  assert.equal(calls.some(call => call.name === 'SavedPaper' && ['list', 'listPage'].includes(call.method)), false);
});

test('a focused paper outside the requested project cannot appear in that project or its exports', async () => {
  const { entities } = fixture();
  entities.SavedPaper.get = async id => ({ id, project_id: 'project-a', title: 'Wrong project paper' });
  const result = await loadLibraryView({ entities, ownerId: 'owner-a', projectId: 'project-b', paperId: 'paper-a' });
  assert.deepEqual(result.papers, []);
  assert.deepEqual(result.failedCollections, ['papers']);
  assert.equal(result.researchers.length, 1);
});

test('an inaccessible requested project fails before loading any collection', async () => {
  const { calls, entities } = fixture();
  entities.Project.get = async () => { throw new Error('Requested project unavailable'); };
  await assert.rejects(loadLibraryView({ entities, ownerId: 'owner-a', projectId: 'foreign-project' }), /unavailable/);
  assert.deepEqual(calls, []);
});

test('mismatched exact IDs and project-filter responses fail closed without fallback', async () => {
  const { entities } = fixture();
  entities.Project.get = async () => ({ id: 'other-project' });
  await assert.rejects(loadLibraryView({ entities, ownerId: 'owner-a', projectId: 'project-b' }), /could not be verified/);
  entities.Project.get = async id => ({ id });
  entities.SavedPaper.filterPage = async () => ({ items: [{ id: 'wrong-project-paper', project_id: 'project-a' }], hasMore: false });
  entities.SavedResearcher.filterPage = async () => { throw new Error('Network unavailable'); };
  const result = await loadLibraryView({ entities, ownerId: 'owner-a', projectId: 'project-b' });
  assert.deepEqual(result.failedCollections, ['papers', 'researchers']);
  assert.deepEqual(result.papers, []);
  assert.equal(result.opportunities.length, 1);
});

test('an unavailable focus is a recoverable collection failure, never a recent-paper fallback', async () => {
  const { entities } = fixture();
  entities.SavedPaper.get = async () => { throw Object.assign(new Error('Not visible'), { code: 'PGRST116' }); };
  let result = await loadLibraryView({ entities, ownerId: 'owner-a', paperId: 'older-paper' });
  assert.deepEqual(result.papers, []);
  assert.deepEqual(result.failedCollections, ['papers']);
  entities.SavedPaper.get = async id => ({ id });
  result = await loadLibraryView({ entities, ownerId: 'owner-a', paperId: 'older-paper' });
  assert.equal(result.papers[0].id, 'older-paper');
  assert.deepEqual(result.failedCollections, []);
});

test('unscoped Library preserves owner-checked pages and partial project-list failure', async () => {
  const { calls, entities } = fixture();
  entities.Project.list = async () => { throw new Error('Projects unavailable'); };
  const result = await loadLibraryView({ entities, ownerId: 'owner-a' });
  assert.equal(result.papers.length, 1);
  assert.equal(result.projectsLoaded, false);
  assert.match(result.notice, /project links could not be loaded/);
  for (const call of calls.filter(call => call.method === 'listPage')) assert.deepEqual(call.args, ['-created_date', 100, 0, 'owner-a']);
});

test('loading an older page rechecks project ownership and preserves filter, owner and offset', async () => {
  const { calls, entities } = fixture();
  entities.Project.get = async id => { calls.push({ name: 'Project', method: 'get', args: [id, 'owner-a'] }); return { id }; };
  entities.SavedPaper.filterPage = async (...args) => {
    calls.push({ name: 'SavedPaper', method: 'filterPage', args });
    return { items: [{ id: 'older-paper', project_id: 'project-b' }], hasMore: false };
  };
  const page = await loadLibraryCollectionPage({ entities, ownerId: 'owner-a', projectId: 'project-b', collection: 'papers', offset: 100 });
  assert.deepEqual(page, { items: [{ id: 'older-paper', project_id: 'project-b' }], hasMore: false });
  assert.deepEqual(calls.filter(call => call.method === 'filterPage')[0], {
    name: 'SavedPaper', method: 'filterPage', args: [{ project_id: 'project-b' }, '-created_date', 100, 100, 'owner-a'],
  });
});

test('owner identity is mandatory before any read', async () => {
  const { calls, entities } = fixture();
  await assert.rejects(loadLibraryView({ entities, ownerId: '' }), /Sign in/);
  assert.deepEqual(calls, []);
});

test('saved scholarly records disclose incomplete bibliographic identity', () => {
  const library = readFileSync(new URL('../src/pages/Library.jsx', import.meta.url), 'utf8');
  assert.match(library, /p\.identity_warning/);
  assert.match(library, /Bibliographic identity is incomplete/);
  assert.match(library, /before treating this as a verified publication/);
});
