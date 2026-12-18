import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { graphScopeFromSearch, graphSearchForScope, graphProjectHref, graphPaperLibraryHref, INVALID_GRAPH_SCOPE } from '../src/lib/research-graph-navigation.mjs';
import { contextualToolPath } from '../src/lib/product-destinations.mjs';
const id = '10000000-0000-4000-8000-000000000001';
const paper = { type: 'paper', entity_id: '20000000-0000-4000-8000-000000000001' };
const scope = 'project:' + id;
test('graph project route round trips and preserves unrelated query parameters', () => {
  assert.equal(graphScopeFromSearch(new URLSearchParams()), '');
  assert.equal(graphScopeFromSearch(new URLSearchParams('project_id=' + id)), scope);
  assert.equal(graphSearchForScope(new URLSearchParams('q=study'), scope).toString(), 'q=study&project_id=' + id);
  assert.equal(graphSearchForScope(new URLSearchParams('project_id=' + id + '&q=study'), '').toString(), 'q=study');
  assert.equal(graphProjectHref(id), '/knowledge-graph?project_id=' + id);
  assert.equal(contextualToolPath('/knowledge-graph', '/projects/' + id), graphProjectHref(id));
});
test('malformed, empty and duplicate explicit project selectors fail closed', () => {
  for (const q of ['project_id=', 'project_id=../other', 'project_id=' + id + '&project_id=' + id]) assert.equal(graphScopeFromSearch(new URLSearchParams(q)), INVALID_GRAPH_SCOPE);
  assert.equal(graphSearchForScope(new URLSearchParams(), INVALID_GRAPH_SCOPE), null);
  assert.equal(graphProjectHref([id]), null);
});
test('paper navigation retains project boundary and exact saved identity', () => {
  assert.equal(graphPaperLibraryHref(paper, scope), '/library?project_id=' + id + '&focus=' + paper.entity_id);
  assert.equal(graphPaperLibraryHref(paper), '/library?focus=' + paper.entity_id);
  assert.equal(graphPaperLibraryHref(paper, INVALID_GRAPH_SCOPE), null);
  assert.equal(graphPaperLibraryHref({...paper, type:'author'}, scope), null);
  assert.equal(graphPaperLibraryHref({...paper, entity_id:'../other'}, scope), null);
});
test('UI uses route-based scope, explicit recovery and canonical private Library', () => {
  const graph = readFileSync(new URL('../src/pages/ResearchKnowledgeGraph.jsx', import.meta.url), 'utf8');
  const journey = readFileSync(new URL('../src/pages/ResearchJourney.jsx', import.meta.url), 'utf8');
  assert.ok(graph.includes('graphScopeFromSearch(searchParams)'));
  assert.ok(graph.includes('scopeResearchKnowledgeGraph(graph, projectScope)'));
  assert.ok(graph.includes('The view has not been widened'));
  assert.ok(graph.includes('graphPaperLibraryHref(selected, projectScope)'));
  assert.ok(journey.includes('graphProjectHref(project?.id)'));
});
