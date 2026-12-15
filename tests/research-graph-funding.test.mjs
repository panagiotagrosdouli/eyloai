import test from 'node:test';
import assert from 'node:assert/strict';
import { buildResearchKnowledgeGraph, scopeResearchKnowledgeGraph } from '../src/lib/research-knowledge-graph.mjs';
import { loadResearchGraphCollections } from '../src/lib/research-graph-collections.mjs';

test('funding graph uses only saved metadata and explicit project links', () => {
  const graph = buildResearchKnowledgeGraph({
    projects: [{ id: 'a' }, { id: 'b' }],
    opportunities: [
      { id: 'g1', title: 'Call 1', project_id: 'a', source: 'Official portal', deadline: '2027-01-15', url: 'https://example.org/call', description: 'private test text' },
      { id: 'g2', title: 'Call 2', project_id: 'b', url: 'javascript:alert(1)' },
      { id: 'g3', title: 'Unlinked', project_id: 'missing' },
      { id: 'duplicate' }, { id: 'duplicate' },
    ],
  });
  assert.equal(graph.coverage.opportunities, 3);
  assert.equal(graph.edges.filter(edge => edge.kind === 'project-opportunity').length, 2);
  assert.equal(graph.nodes.find(node => node.id === 'opportunity:g1').href, '/library?tab=opportunities&project_id=a');
  assert.equal(graph.nodes.find(node => node.id === 'opportunity:g2').source_url, '');
  assert.match(graph.nodes.find(node => node.id === 'opportunity:g1').provenance, /not verified/);
  assert.ok(!JSON.stringify(graph).includes('private test text'));
  assert.ok(!graph.nodes.some(node => node.id === 'opportunity:duplicate'));
  const scoped = scopeResearchKnowledgeGraph(graph, 'project:a');
  assert.deepEqual(scoped.nodes.map(node => node.id), ['project:a', 'opportunity:g1']);
  assert.ok(scoped.edges.every(edge => !edge.inferred));
});

test('funding collection reads are owner scoped and report partial provider failure', async () => {
  const entities = Object.fromEntries(['SavedPaper', 'SavedResearcher', 'Project', 'Note', 'LifeTask'].map(name => [name, { list: async () => [] }]));
  let calls = 0;
  entities.SavedOpportunity = { list: async (...args) => {
    calls++;
    assert.deepEqual(args, ['-created_date', 251, 'owner-a']);
    throw new Error('test failure');
  } };
  const graph = await loadResearchGraphCollections({ entities, ownerId: 'owner-a', files: { listMetadata: async () => [] } });
  assert.equal(calls, 1);
  assert.deepEqual(graph.unavailable, ['opportunities']);
  assert.deepEqual(graph.collections.opportunities, []);
  assert.equal(graph.allUnavailable, false);
});
