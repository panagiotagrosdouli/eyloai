import test from 'node:test';
import assert from 'node:assert/strict';
import { collectEyraEvidence, readScholarlyEvidenceBundle } from '../src/lib/eyra-evidence-fanout.mjs';
const intent = {papers:true,people:true,funding:true};
const adapters = () => ({
  searchPapers: async () => ({papers:[{id:'P1'}],source_status:[{id:'openalex',status:'available'}]}),
  searchAuthors: async () => [{id:'A1'}],
  searchInstitutions: async () => [{id:'I1'}],
  searchFunding: async () => ({items:[{id:'F1'}],source:'Grants.gov',partial_results:false}),
  buildEvidence: (groups,failedCount) => ({groups,failedCount,blocks:[],sources:[]}),
});
test('immediate adapter failure preserves independent groups and sanitized failure count',async()=>{
  const a=adapters();a.searchPapers=()=>{throw Error('private upstream detail');};
  const result=await collectEyraEvidence(intent,'query',undefined,a);
  assert.equal(result.failedCount,1);
  assert.deepEqual(Object.keys(result.groups),['researchers','institutions','funding']);
  assert.doesNotMatch(JSON.stringify(result),/private upstream detail/);
});
test('invalid envelopes and sparse arrays count as failures, not empty successes',async()=>{
  const a=adapters();a.searchPapers=async()=>({html:'SPA fallback'});a.searchAuthors=async()=>Array(1);a.searchInstitutions=async()=>null;a.searchFunding=async()=>({items:'bad'});
  const result=await collectEyraEvidence(intent,'query',undefined,a);
  assert.equal(result.failedCount,4);assert.deepEqual(result.groups,{});
});
test('valid empty results remain distinct from malformed source status',async()=>{
  const a=adapters();a.searchPapers=async()=>({papers:[],source_status:{bad:true}});a.searchFunding=async()=>({items:[],source:'Grants.gov',partial_results:false});
  const result=await collectEyraEvidence(intent,'query',undefined,a);
  assert.equal(result.failedCount,1);assert.deepEqual(result.groups.funding.items,[]);assert.equal('papers' in result.groups,false);
});
test('missing adapter is isolated and existing arguments are preserved',async()=>{
  const a=adapters(),controller=new AbortController();delete a.searchAuthors;
  a.searchPapers=async (q,options)=>{assert.equal(q,'query');assert.deepEqual(options,{limit:16,signal:controller.signal});return {papers:[]};};
  a.searchInstitutions=async (q,limit,options)=>{assert.equal(q,'query');assert.equal(limit,4);assert.deepEqual(options,{throwOnError:true,signal:controller.signal});return [];};
  const result=await collectEyraEvidence(intent,'query',controller.signal,a);
  assert.equal(result.failedCount,1);assert.deepEqual(result.groups.papers.status,[]);
});
test('aborted retrieval never builds an evidence packet',async()=>{
  const a=adapters(),controller=new AbortController();a.searchPapers=async()=>{controller.abort();return {papers:[]};};a.buildEvidence=()=>{throw Error('must not build');};
  await assert.rejects(collectEyraEvidence(intent,'query',controller.signal,a),{name:'AbortError'});
  await assert.rejects(collectEyraEvidence(intent,'query',controller.signal,{}),{name:'AbortError'});
});
test('no intent returns without requiring any provider or evidence builder',async()=>{
  assert.deepEqual(await collectEyraEvidence({},'hello',undefined,{}),{query:'hello',blocks:[],sources:[],attempted:false});
});

test('explicit scholarly status must identify unique indexes and at least one successful source', async () => {
  const a = adapters();
  for (const source_status of [
    [], [null], Array(1), ['openalex'], [{status:'available'}],
    [{id:' ',status:'available'}], [{id:' openalex',status:'available'}],
    [{id:'openalex',status:'unknown'}],
    [{id:'openalex',status:'available'},{id:'openalex',status:'unavailable'}],
    [{id:'openalex',status:'unavailable'}],
  ]) {
    const bundle = {papers:[{id:'unconfirmed'}],source_status};
    assert.throws(() => readScholarlyEvidenceBundle(bundle,true), /source status|No scholarly index/);
    a.searchPapers = async () => bundle;
    const result = await collectEyraEvidence(intent,'query',undefined,a);
    assert.equal(result.failedCount,1);
    assert.equal('papers' in result.groups,false);
    assert.equal(result.groups.funding.items.length,1);
  }
});

test('confirmed empty and partial scholarly retrieval remain usable without trusting count metadata', () => {
  const status = [{id:'openalex',status:'available'}, {id:'crossref',status:'unavailable'}];
  assert.deepEqual(readScholarlyEvidenceBundle({papers:[],source_status:status,available_source_count:0},true),{items:[],status});
  assert.throws(() => readScholarlyEvidenceBundle({papers:[]},true),/source status/);
  assert.deepEqual(readScholarlyEvidenceBundle({papers:[]}),{items:[],status:[]});
});

test('funding coverage is required and partial results retain their source status',async()=>{
 const a=adapters();
 for(const bundle of [{items:[]},{items:[],source:' ',partial_results:false},{items:[],source:'Grants.gov',partial_results:'false'},{items:Array(1),source:'Grants.gov',partial_results:false}]){
  a.searchFunding=async()=>bundle;
  const result=await collectEyraEvidence(intent,'query',undefined,a);
  assert.equal(result.failedCount,1);assert.equal('funding' in result.groups,false);
  assert.equal(result.groups.papers.items.length,1);
 }
 a.searchFunding=async()=>({items:[{id:'F1'}],source:'Grants.gov',partial_results:true});
 const result=await collectEyraEvidence(intent,'query',undefined,a);
 assert.equal(result.failedCount,0);assert.equal(result.groups.funding.partial_results,true);
 assert.deepEqual(result.groups.funding.items,[{id:'F1'}]);
});
