import test from 'node:test';
import assert from 'node:assert/strict';
import { buildResearchGraphTopology } from '../src/lib/research-graph-export.mjs';
const nodes=[{id:'secret-original',type:'paper',label:'Private title',source_url:'https://private.example',details:'private notes'},{id:'private-second',type:'paper'}];
const edge={id:'private-edge',from:'secret-original',to:'private-second',kind:'citation',inferred:false,provenance:'secret evidence'};
test('graph topology exports ephemeral ids and relationship types without private metadata',()=>{
 const out=buildResearchGraphTopology(nodes,[edge]);
 assert.deepEqual(out.nodes,[{id:'n1',type:'paper'},{id:'n2',type:'paper'}]);assert.deepEqual(out.edges,[{from:'n1',to:'n2',kind:'citation',inferred:false}]);assert.equal(out.anonymityGuaranteed,false);
 const text=JSON.stringify(out);for(const value of ['secret-original','private-second','Private title','private.example','private notes','private-edge','secret evidence'])assert.ok(!text.includes(value));
});
test('graph topology fails closed for ambiguous records and unrecognized links',()=>{
 for(const bad of [{...edge,to:'unloaded'},{...edge,inferred:true},{...edge,kind:'private text'},{...edge,to:edge.from}])assert.throws(()=>buildResearchGraphTopology(nodes,[bad]));
 assert.throws(()=>buildResearchGraphTopology([nodes[0],nodes[0]],[]));
 assert.throws(()=>buildResearchGraphTopology(nodes,[edge,edge]));
 assert.throws(()=>buildResearchGraphTopology(Array(121).fill(nodes[0]),[]));
});
test('topic similarity remains explicitly inferred and citation remains recorded',()=>{
 const out=buildResearchGraphTopology(nodes,[edge,{...edge,id:'other',kind:'topic-similarity',inferred:true}]);
 assert.equal(out.edges[1].inferred,true);assert.equal(out.edges[0].inferred,false);
});

test('graph topology requires typed directional relationships, not just known labels',()=>{
 const typed=[{id:'p',type:'paper'},{id:'a',type:'author'},{id:'i',type:'institution'},{id:'t',type:'topic'}];
 const link=(from,to,kind)=>({id:kind+from+to,from,to,kind,inferred:false});
 assert.equal(buildResearchGraphTopology(typed,[link('a','p','authorship'),link('a','i','publication-affiliation'),link('p','t','indexed-topic')]).edges.length,3);
 for(const bad of [link('a','p','citation'),link('p','a','authorship'),link('i','a','publication-affiliation'),link('t','p','indexed-topic')]) {
  assert.throws(()=>buildResearchGraphTopology(typed,[bad]),/endpoint types/);
 }
});
