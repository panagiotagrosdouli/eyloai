import test from 'node:test';
import assert from 'node:assert/strict';
import { runQueuedJob } from '../server/eyra-queue-worker.mjs';
const job={ownerId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',requestId:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',tool:'tasks.list',notBefore:1000,status:'queued',version:1,leaseId:null,leaseUntil:null};

test('impossible queued versions and noncanonical identity are rejected before any dependency access',async()=>{
  for(const candidate of [{...job,version:0},{...job,version:2},{...job,version:3},{...job,version:100},{...job,ownerId:job.ownerId.toUpperCase()},{...job,requestId:job.requestId.toUpperCase()}]){
    const calls=[];
    const deps=new Proxy({}, {get(_target,key){calls.push(key);throw Error('unexpected dependency');}});
    assert.deepEqual(await runQueuedJob(candidate,deps),{status:'invalid_candidate'},JSON.stringify(candidate));
    assert.deepEqual(calls,[]);
  }
});
test('canonical version-one queued candidate still executes and settles exact version-three receipt',async()=>{
  let current={...job};const calls=[];
  const deps={now:()=>1000,newLeaseId:()=> 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',authorize:async(_j,phase)=>{calls.push(phase);return true;},read:async()=>({...current}),persist:async(j,event)=>{
    assert.deepEqual(j,current);
    assert.equal(event.expectedVersion,current.version);
    calls.push(event.type);
    current={...current,status:event.type==='claim'?'running':'completed',version:current.version+1,leaseId:event.type==='claim'?event.leaseId:null,leaseUntil:event.type==='claim'?event.leaseUntil:null};
    return {...current};
  },executeAndRecord:async j=>{calls.push('execute');return {ownerId:j.ownerId,requestId:j.requestId,version:j.version,leaseId:j.leaseId,recorded:true};}};
  assert.deepEqual(await runQueuedJob(job,deps),{status:'completed'});
  assert.equal(current.version,3);
  assert.deepEqual(calls,['claim','claim','execute','execute','complete']);
});
