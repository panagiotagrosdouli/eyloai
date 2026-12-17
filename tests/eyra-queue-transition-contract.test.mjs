import test from 'node:test';
import assert from 'node:assert/strict';
import { createQueueIntent, transitionQueueIntent } from '../server/eyra-queue-policy.mjs';
import { runOwnerQueueTick } from '../server/eyra-queue-tick.mjs';
const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const id=n=>'bbbbbbbb-bbbb-4bbb-8bbb-'+String(n).padStart(12,'0');
const now=1000;
const draft=n=>createQueueIntent(owner,{requestId:id(n),tool:'tasks.list',notBefore:now},now);
const change=(job,type,extra={})=>transitionQueueIntent(job,{ownerId:owner,expectedVersion:job.version,type,...extra},now);
const queued=n=>change(draft(n),'approve');
const running=n=>change(queued(n),'claim',{leaseId:id(100+n),leaseUntil:now+1000});

test('impossible state and version pairs fail before producing a transition',()=>{
  for(const [job,type] of [[{...draft(1),version:1},'approve'],[{...queued(1),version:2},'cancel'],[{...running(1),version:3},'complete'],[{...queued(1),leaseId:id(9)},'cancel'],[{...running(1),leaseUntil:now},'cancel']]){
    assert.throws(()=>change(job,type,{leaseId:job.leaseId}),/INVALID_QUEUE_STATE/);
  }
});
test('a malformed due row blocks the entire batch before any authorization or claim',async()=>{
  let calls=0;
  const deps={now:()=>now,listDue:async()=>[queued(1),{...queued(2),version:2}],worker:{authorize:async()=>{calls++;return false;}}};
  await assert.rejects(runOwnerQueueTick(owner,deps),/INVALID_DUE_BATCH/);
  assert.equal(calls,0);
});
test('reachable approval, claim, completion and cancellation preserve canonical versions',()=>{
  assert.equal(queued(1).version,1);
  assert.equal(running(1).version,2);
  assert.equal(change(running(1),'complete',{leaseId:id(101)}).version,3);
  assert.equal(change(draft(1),'cancel').version,1);
  assert.equal(change(queued(1),'cancel').version,2);
  assert.equal(change(running(1),'cancel').status,'needs_review');
});
