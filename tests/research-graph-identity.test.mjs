import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildResearchKnowledgeGraph } from '../src/lib/research-knowledge-graph.mjs';

const oa = id => 'https://openalex.org/' + id;
test('duplicate saved record IDs with inconsistent metadata cannot contribute nodes or links', () => {
  const graph = buildResearchKnowledgeGraph({
    projects: [{id:'project-a'}, {id:'project-b'}],
    notes: [{id:'n',project_id:'project-a'}, {id:'n',project_id:'project-b'}],
    papers: [{id:'p',source_id:oa('W1'),referenced_work_ids:[oa('W2')]}, {id:'p',source_id:oa('W3')}, {id:'q',source_id:oa('W2')}],
  });
  assert.equal(graph.coverage.ambiguousSavedIdentities,2);
  assert.equal(graph.nodes.some(node=>node.id==='note:n'||node.id==='paper:p'),false);
  assert.equal(graph.edges.length,0);
});
test('canonical casing unifies exact author, institution and topic identities',()=>{
  const graph=buildResearchKnowledgeGraph({papers:[
    {id:'p',authorships:[{author_id:'HTTPS://OPENALEX.ORG/a1',institutions:[{id:oa('i1')}]}],openalex_topics:[{id:oa('t1')}]},
    {id:'q',authorships:[{author_id:oa('A1'),institutions:[{id:oa('I1')}]}],openalex_topics:[{id:oa('T1')}]},
  ],researchers:[{id:'r',openalex_id:oa('A1')}]});
  assert.equal(graph.nodes.filter(node=>node.type==='researcher'||node.type==='author').length,1);
  assert.equal(graph.nodes.filter(node=>node.type==='institution').length,1);
  assert.equal(graph.nodes.filter(node=>node.type==='topic').length,1);
  assert.equal(graph.edges.filter(edge=>edge.kind==='topic-similarity').length,1);
});
test('publication affiliation evidence is kept separately for each saved work',()=>{
  const authorships=[{author_id:oa('A1'),institutions:[{id:oa('I1')}]}];
  const graph=buildResearchKnowledgeGraph({papers:[{id:'p',url:'https://example.org/p',authorships},{id:'q',url:'https://example.org/q',authorships}]});
  const edges=graph.edges.filter(edge=>edge.kind==='publication-affiliation');
  assert.equal(edges.length,2);
  assert.deepEqual(edges.map(edge=>edge.evidence_work),['paper:p','paper:q']);
  assert.deepEqual(edges.map(edge=>edge.source_url),['https://example.org/p','https://example.org/q']);
  assert.equal(new Set(edges.map(edge=>edge.id)).size,2);
});
test('duplicate identities beyond the display bound are withheld and invalid IDs cannot create records',()=>{
  const projects=[{id:'ambiguous'}, ...Array.from({length:250},(_,i)=>({id:'p'+i})), {id:'ambiguous'},{id:{}},{id:42}];
  const graph=buildResearchKnowledgeGraph({projects});
  assert.equal(graph.coverage.ambiguousSavedIdentities,1);
  assert.equal(graph.coverage.projects,250);
  assert.equal(graph.nodes.some(node=>node.id==='project:ambiguous'),false);
  assert.equal(graph.nodes.some(node=>node.id==='project:42'||node.id==='project:[object Object]'),false);
});

test('graph inspector exposes each affiliation evidence work and reports withheld identities',()=>{
  const source=readFileSync(new URL('../src/pages/ResearchKnowledgeGraph.jsx',import.meta.url),'utf8');
  assert.match(source,/Evidence work:/);
  assert.match(source,/work.id === edge.evidence_work/);
  assert.match(source,/graph.coverage.ambiguousSavedIdentities > 0/);
});
