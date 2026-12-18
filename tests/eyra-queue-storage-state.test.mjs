import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readQueueIntent, listDueQueueIntents, listExpiredQueueIntents, persistQueueTransition } from '../server/eyra-queue-storage.mjs';

const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const requestId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const lease='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const identity={user:{id:owner},serverKey:'sb_secret_fixture',supabaseUrl:'https://queue-test.supabase.co'};
const originalFetch=globalThis.fetch, originalGate=process.env.EYRA_QUEUE_STORAGE_ENABLED;
after(()=>{globalThis.fetch=originalFetch;if(originalGate===undefined)delete process.env.EYRA_QUEUE_STORAGE_ENABLED;else process.env.EYRA_QUEUE_STORAGE_ENABLED=originalGate;});
const base={user_id:owner,request_id:requestId,tool:'tasks.list',not_before_ms:100,status:'awaiting_approval',version:0,lease_id:null,lease_until_ms:null};
const running={...base,status:'running',version:2,lease_id:lease,lease_until_ms:200};
function fixture(row){process.env.EYRA_QUEUE_STORAGE_ENABLED='true';const calls=[];globalThis.fetch=async(_url,options)=>{calls.push(options.method);return Response.json([row]);};return calls;}

test('read accepts every reachable state and rejects impossible versions and leases',async()=>{
  for(const [status,version] of [['awaiting_approval',0],['queued',1],['cancelled',1],['cancelled',2],['completed',3],['needs_review',3]]){
    fixture({...base,status,version});assert.equal((await readQueueIntent(identity,requestId)).version,version);
  }
  fixture(running);assert.equal((await readQueueIntent(identity,requestId)).leaseId,lease);
  for(const row of [{...base,version:1},{...base,status:'queued',version:2},{...base,status:'completed',version:2},{...base,status:'cancelled',version:3},{...base,status:'needs_review',version:2},{...running,version:3},{...running,lease_until_ms:100},{...running,lease_id:lease.toUpperCase()}]){
    fixture(row);await assert.rejects(readQueueIntent(identity,requestId),/QUEUE_INVALID_RECEIPT/);
  }
});
test('due and recovery batches reject impossible versions before a caller can transition them',async()=>{
  fixture({...base,status:'queued',version:2});await assert.rejects(listDueQueueIntents(identity,200),/QUEUE_INVALID_RECEIPT/);
  fixture({...running,version:3});await assert.rejects(listExpiredQueueIntents(identity,200),/QUEUE_INVALID_RECEIPT/);
  fixture({...base,status:'queued',version:1});assert.equal((await listDueQueueIntents(identity,200)).length,1);
  fixture(running);assert.equal((await listExpiredQueueIntents(identity,200)).length,1);
});
test('a malformed persisted state cannot trigger a conditional mutation',async()=>{
  const calls=fixture({...base,status:'queued',version:2});
  await assert.rejects(persistQueueTransition(identity,requestId,{ownerId:owner,expectedVersion:2,type:'cancel'},200),/QUEUE_INVALID_RECEIPT/);
  assert.deepEqual(calls,['GET']);
});
