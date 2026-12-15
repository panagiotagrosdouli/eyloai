import test from 'node:test';
import assert from 'node:assert/strict';
import { findCrossProjectLinks } from '../src/lib/research-cross-project-links.mjs';
const work = n => 'https://openalex.org/W'+n;
const topic = n => 'https://openalex.org/T'+n;
const project = n => ({id:'project:p'+n,type:'project',label:'Project '+n});
const paper = (n,w) => ({id:'paper:w'+n,type:'paper',label:'Same title',openalex_id:work(w)});
const topicNode = n => ({id:'topic:'+topic(n),type:'topic',label:'Robotics',entity_id:topic(n)});
const edge = (kind,from,to,inferred=false) => ({kind,from:from.id,to:to.id,inferred});
function fixture(){
  const p1=project(1),p2=project(2),p3=project(3),p4=project(4),w1=paper(1,1),w2=paper(2,1),w3=paper(3,3),w4=paper(4,4),t=topicNode(1);
  return {nodes:[p1,p2,p3,p4,w1,w2,w3,w4,t],edges:[edge('project-paper',p1,w1),edge('project-paper',p2,w2),edge('project-paper',p3,w3),edge('project-paper',p4,w4),edge('indexed-topic',w1,t),edge('indexed-topic',w2,t),edge('indexed-topic',w3,t)]};
}
test('exact shared work ranks before topic-only links and returns supporting saved records',()=>{
  const matches=findCrossProjectLinks(fixture(),'project:p1');
  assert.deepEqual(matches.map(m=>m.projectId),['project:p2','project:p3']);
  assert.equal(matches[0].sharedWorks,1);
  assert.equal(matches[0].sharedTopics,1);
  assert.equal(matches[0].evidence[0].sourceUrl,work(1));
  assert.equal(matches[0].evidence[0].selectedPaper.id,'paper:w1');
  assert.equal(matches[0].evidence[0].relatedPaper.id,'paper:w2');
  assert.match(matches[1].evidence[0].provenance,/not a citation or evidence of agreement/);
});
test('title equality, inferred links and missing endpoints never imply a connection',()=>{
  const graph=fixture();
  graph.edges=graph.edges.filter(e=>e.kind!=='indexed-topic');
  graph.edges.push({kind:'indexed-topic',from:'paper:w1',to:'topic:'+topic(1),inferred:true},{kind:'project-paper',from:'project:p1',to:'paper:missing',inferred:false});
  assert.deepEqual(findCrossProjectLinks(graph,'project:p1').map(m=>m.projectId),['project:p2']);
  assert.deepEqual(findCrossProjectLinks(graph,'project:missing'),[]);
  assert.deepEqual(findCrossProjectLinks(graph,'paper:w1'),[]);
});
test('deduplicates evidence and limits both related projects and supporting rows',()=>{
  const graph=fixture();
  for(let i=5;i<15;i++){
    const p=project(i),w=paper(i,1);graph.nodes.push(p,w);graph.edges.push(edge('project-paper',p,w),edge('project-paper',p,w));
  }
  for(let i=2;i<10;i++){
    const t=topicNode(i);graph.nodes.push(t);graph.edges.push(edge('indexed-topic',graph.nodes.find(n=>n.id==='paper:w1'),t),edge('indexed-topic',graph.nodes.find(n=>n.id==='paper:w2'),t));
  }
  const result=findCrossProjectLinks(graph,'project:p1');
  assert.equal(result.length,5);
  assert.equal(result[0].sharedWorks,1);
  assert.equal(result[0].sharedTopics,9);
  assert.equal(result[0].evidence.length,3);
  assert.deepEqual(findCrossProjectLinks({...graph,edges:[...graph.edges].reverse()},'project:p1'),result);
});
test('noncanonical identifiers cannot produce links or external source URLs',()=>{
  const graph=fixture();
  for(const node of graph.nodes){if(node.type==='paper')node.openalex_id='https://evil.example/W1';if(node.type==='topic')node.entity_id='https://evil.example/T1';}
  assert.deepEqual(findCrossProjectLinks(graph,'project:p1'),[]);
});
