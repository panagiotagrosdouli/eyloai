import test from 'node:test';
import assert from 'node:assert/strict';
import { buildResearchKnowledgeGraph, scopeResearchKnowledgeGraph } from '../src/lib/research-knowledge-graph.mjs';

const oa = id => 'https://openalex.org/' + id;
const graph = buildResearchKnowledgeGraph({
  projects: [{ id: 'a', title: 'Project A' }, { id: 'b', title: 'Project B' }],
  notes: [{ id: 'na', project_id: 'a' }, { id: 'nb', project_id: 'b' }],
  papers: [
    { id: 'p1', project_id: 'a', source_id: oa('W1'), referenced_work_ids: [oa('W2'), oa('W3')], authorships: [{ author_id: oa('A1'), institutions: [{ id: oa('I1') }] }], openalex_topics: [{ id: oa('T1') }] },
    { id: 'p2', project_id: 'a', source_id: oa('W2'), openalex_topics: [{ id: oa('T1') }] },
    { id: 'p3', project_id: 'b', source_id: oa('W3'), authorships: [{ author_id: oa('A1'), institutions: [{ id: oa('I2') }] }], openalex_topics: [{ id: oa('T1') }] },
  ],
  researchers: [{ id: 'r1', project_id: 'a', openalex_id: oa('A2'), openalex_topics: [{ id: oa('T2') }] }],
});

test('project view keeps direct workspace records and source relationships without cross-project traversal', () => {
  const scoped = scopeResearchKnowledgeGraph(graph, 'project:a');
  const ids = new Set(scoped.nodes.map(node => node.id));
  for (const id of ['project:a', 'note:na', 'paper:p1', 'paper:p2', 'author:' + oa('A1'), 'author:' + oa('A2'), 'institution:' + oa('I1'), 'topic:' + oa('T1'), 'topic:' + oa('T2')]) assert.ok(ids.has(id), id);
  for (const id of ['project:b', 'note:nb', 'paper:p3', 'institution:' + oa('I2')]) assert.ok(!ids.has(id), id);
  assert.equal(scoped.edges.filter(edge => edge.kind === 'citation').length, 1);
  assert.ok(scoped.edges.some(edge => edge.kind === 'citation' && edge.to === 'paper:p2'));
  assert.ok(scoped.edges.every(edge => ids.has(edge.from) && ids.has(edge.to)));
  assert.ok(scoped.edges.filter(edge => edge.kind === 'publication-affiliation').every(edge => edge.evidence_work === 'paper:p1'));
});

test('empty or invalid scope never silently widens the view', () => {
  assert.deepEqual(scopeResearchKnowledgeGraph(graph, 'project:missing'), { nodes: [], edges: [] });
  assert.deepEqual(scopeResearchKnowledgeGraph(graph, 'paper:p1'), { nodes: [], edges: [] });
  assert.deepEqual(scopeResearchKnowledgeGraph(graph), { nodes: graph.nodes, edges: graph.edges });
  const isolated = buildResearchKnowledgeGraph({ projects: [{ id: 'empty' }] });
  assert.equal(scopeResearchKnowledgeGraph(isolated, 'project:empty').nodes.length, 1);
});

test('scoping preserves provenance and does not mutate the source graph', () => {
  const before = JSON.stringify(graph);
  const scoped = scopeResearchKnowledgeGraph(graph, 'project:a');
  for (const edge of scoped.edges) assert.ok(graph.edges.includes(edge));
  assert.equal(JSON.stringify(graph), before);
});
