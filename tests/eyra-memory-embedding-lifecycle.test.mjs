import test from 'node:test';
import assert from 'node:assert/strict';
import { embedMemoryIfCurrent, memoryEmbeddingInput } from '../server/eyra-memory-embedding-lifecycle.mjs';
import { rankHybridMemory } from '../server/eyra-hybrid-memory-ranking.mjs';
const ownerId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const memoryId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const epoch = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const other = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const clock = Date.parse('2026-12-15T12:00:00Z');
const options = { ownerId, memoryId, model:'fixture-v1', dimensions:2, enabled:true, now:()=>clock };
const snapshot = () => ({ consent:{user_id:ownerId,memory_enabled:true,semantic_enabled:true,epoch}, memory:{id:memoryId,user_id:ownerId,category:'interest',content:'Ρομποτική robotics',provenance:'user_asserted',expires_at:'2027-01-01T00:00:00Z'} });
function fixture(first = snapshot(), second = first, receiptOverride) {
  const calls = [];
  let reads = 0;
  const adapters = {
    readSnapshot: async scope => { calls.push('read'); assert.equal(scope.ownerId,ownerId); assert.equal(scope.memoryId,memoryId); return reads++===0?first:second; },
    embed: async input => { calls.push('embed'); assert.equal(input.model,options.model); assert.equal(input.text,memoryEmbeddingInput(first.memory).text); return {model:options.model,vector:[1,0]}; },
    persistIfCurrent: async input => { calls.push('persist'); assert.deepEqual(input.vector,[1,0]); assert.equal(input.consentEpoch,epoch); assert.equal(input.revision,memoryEmbeddingInput(first.memory).revision); return receiptOverride===undefined?{ownerId,memoryId,consentEpoch:epoch,revision:input.revision,model:options.model,dimensions:2}:receiptOverride; },
  };
  return {calls,adapters};
}
test('canonical provider input and revision change on exact content or category edits',()=>{
  const m=snapshot().memory, input=memoryEmbeddingInput(m);
  assert.match(input.revision,/^[0-9a-f]{64}$/);
  assert.deepEqual(memoryEmbeddingInput({...m}),input);
  assert.notEqual(memoryEmbeddingInput({...m,content:m.content+' '}).revision,input.revision);
  assert.notEqual(memoryEmbeddingInput({...m,category:'goal'}).revision,input.revision);
  assert.throws(()=>memoryEmbeddingInput({...m,provenance:'model'}),/Invalid/);
});
test('disabled feature never reads memory or calls provider',async()=>{
  const f=fixture();assert.deepEqual(await embedMemoryIfCurrent({...options,enabled:false},f.adapters),{status:'disabled'});assert.deepEqual(f.calls,[]);
});
test('both consents required; expired or deleted memory never leaves process',async()=>{
  for(const [i,s] of [snapshot(),snapshot(),snapshot(),snapshot()].entries()){
    if(i===0)s.consent.memory_enabled=false;
    if(i===1)s.consent.semantic_enabled=false;
    if(i===2)s.memory.expires_at=new Date(clock).toISOString();
    if(i===3)s.memory=null;
    const f=fixture(s);assert.deepEqual(await embedMemoryIfCurrent(options,f.adapters),{status:'ineligible'});assert.deepEqual(f.calls,['read']);
  }
});
test('foreign identities and malformed consent fail before embedding',async()=>{
  for(const mutate of [s=>s.consent.user_id=other,s=>s.memory.user_id=other,s=>s.memory.id=other,s=>s.consent.epoch=null,s=>s.consent.semantic_enabled='true']){
    const s=snapshot();mutate(s);const f=fixture(s);await assert.rejects(embedMemoryIfCurrent(options,f.adapters),/Unverified/);assert.deepEqual(f.calls,['read']);
  }
});
test('revocation, re-consent, edit, deletion and expiry during embedding discard result',async()=>{
  for(const mutate of [s=>s.consent.semantic_enabled=false,s=>s.consent.epoch=other,s=>s.memory.content+=' edited',s=>s.memory=null,s=>s.memory.expires_at=new Date(clock).toISOString()]){
    const s=snapshot();mutate(s);const f=fixture(snapshot(),s);assert.deepEqual(await embedMemoryIfCurrent(options,f.adapters),{status:'superseded'});assert.deepEqual(f.calls,['read','embed','read']);
  }
});
test('invalid model and vectors fail without storing, even sparse arrays',async()=>{
  for(const result of [{model:'other',vector:[1,0]},{model:options.model,vector:[0,0]},{model:options.model,vector:[NaN,1]},{model:options.model,vector:Array(2)},{model:options.model,vector:[1]}]){
    const f=fixture();f.adapters.embed=async()=>result;await assert.rejects(embedMemoryIfCurrent(options,f.adapters),/Invalid memory embedding response/);assert.deepEqual(f.calls,['read']);
  }
});
test('atomic persistence conflict is not reported as stored and receipt mismatch fails',async()=>{
  const f=fixture(snapshot(),snapshot(),null);assert.deepEqual(await embedMemoryIfCurrent(options,f.adapters),{status:'superseded'});
  const bad=fixture(snapshot(),snapshot(),{ownerId:other});await assert.rejects(embedMemoryIfCurrent(options,bad.adapters),/Unverified memory embedding receipt/);
});
test('successful lifecycle revision binds ranking candidate; edited content loses semantic rank',async()=>{
  const f=fixture();const stored=await embedMemoryIfCurrent(options,f.adapters);assert.equal(stored.status,'stored');assert.deepEqual(f.calls,['read','embed','read','persist']);
  const memory=snapshot().memory;
  const row={...memory,revision:stored.revision,lexicalScore:0,embedding:{model:stored.model,consentEpoch:stored.consentEpoch,revision:stored.revision,vector:[1,0]}};
  const rank=candidates=>rankHybridMemory({ownerId,memoryConsent:true,semanticConsent:true,consentEpoch:epoch,candidates,queryEmbedding:{model:stored.model,consentEpoch:epoch,vector:[1,0]},minCosine:0.5,now:clock});
  assert.equal(rank([row]).matches[0].id,memoryId);
  assert.deepEqual(rank([{...row,revision:memoryEmbeddingInput({...memory,content:'changed'}).revision}]).matches,[]);
  assert.doesNotMatch(JSON.stringify(stored),/Ρομποτική|vector/);
});
test('aborted provider request cannot proceed to persistence',async()=>{
  const f=fixture(),controller=new AbortController();f.adapters.embed=async()=>{controller.abort();return {model:options.model,vector:[1,0]};};
  await assert.rejects(embedMemoryIfCurrent({...options,signal:controller.signal},f.adapters),{name:'AbortError'});assert.deepEqual(f.calls,['read']);
});
