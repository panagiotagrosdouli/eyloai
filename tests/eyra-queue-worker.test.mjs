import test from 'node:test';
import assert from 'node:assert/strict';
import { runQueuedJob } from '../server/eyra-queue-worker.mjs';
const policyKeys=["ownerId","requestId","tool","notBefore","status","version","leaseId","leaseUntil"];
function sameJob(a,b){return !!a&&!!b&&policyKeys.every(key=>a[key]===b[key]);}
const leaseId="20000000-0000-4000-8000-000000000001";
const job={"ownerId":"00000000-0000-4000-8000-000000000001","requestId":"10000000-0000-4000-8000-000000000001","tool":"tasks.list","notBefore":1000,"status":"queued","version":1,"leaseId":null,"leaseUntil":null};
function fixture(){
  let current={...job},clock=1000,calls=[];
  const deps={
    now:()=>clock,newLeaseId:()=>leaseId,
    authorize:async(j,phase)=>{calls.push(phase);return true;},
    read:async()=>({...current}),
    persist:async(j,event,at)=>{
      calls.push(event.type);
      if(!sameJob(j,current))throw Error('conflict');
      current={...current,status:event.type==='claim'?'running':event.type==='complete'?'completed':'needs_review',version:current.version+1,leaseId:event.type==='claim'?event.leaseId:null,leaseUntil:event.type==='claim'?event.leaseUntil:null};
      return {...current};
    },
    executeAndRecord:async j=>{calls.push('execute');return {ownerId:j.ownerId,requestId:j.requestId,version:j.version,leaseId:j.leaseId,recorded:true};}
  };
  return {deps,calls,setClock:value=>{clock=value;}};
}
test("approved due task claims, executes and confirms completion",async()=>{const {deps,calls}=fixture();assert.equal((await runQueuedJob(job,deps)).status,'completed');assert.deepEqual(calls,['claim','claim','execute','execute','complete']);});
test("future or disallowed task never contacts dependencies",async()=>{const {deps,calls}=fixture();assert.equal((await runQueuedJob({...job,notBefore:1001},deps)).status,'not_due');assert.equal((await runQueuedJob({...job,tool:'project.create'},deps)).status,'invalid_candidate');assert.deepEqual(calls,[]);});
test("revoked grant before claim prevents execution",async()=>{const {deps,calls}=fixture();deps.authorize=async()=>false;assert.equal((await runQueuedJob(job,deps)).status,'not_authorized');assert.deepEqual(calls,[]);});
test("uncertain claim never dispatches",async()=>{const {deps,calls}=fixture();deps.persist=async()=>null;assert.equal((await runQueuedJob(job,deps)).status,'claim_unconfirmed');assert.deepEqual(calls,['claim']);});
test("revoked grant after claim marks review without dispatch",async()=>{const {deps,calls}=fixture();deps.authorize=async(j,phase)=>phase==='claim';assert.equal((await runQueuedJob(job,deps)).status,'needs_review');assert.deepEqual(calls,['claim','fail']);});
test("changed lease or cancelled job never dispatches",async()=>{const {deps,calls}=fixture();deps.read=async()=>null;assert.equal((await runQueuedJob(job,deps)).status,'needs_review_unconfirmed');assert.deepEqual(calls,['claim','claim','execute']);});
test("unverified result receipt does not complete",async()=>{const {deps,calls}=fixture();deps.executeAndRecord=async()=>({recorded:true});assert.equal((await runQueuedJob(job,deps)).status,'needs_review');assert.equal(calls.at(-1),'fail');});
test("expired lease after execution never completes or retries",async()=>{const {deps,calls,setClock}=fixture();const original=deps.executeAndRecord;deps.executeAndRecord=async j=>{const r=await original(j);setClock(j.leaseUntil);return r;};assert.equal((await runQueuedJob(job,deps)).status,'needs_review_unconfirmed');assert.equal(calls.at(-1),'execute');});
test("ambiguous completion does not report success",async()=>{const {deps}=fixture();const original=deps.persist;deps.persist=async(j,e,t)=>e.type==='complete'?null:original(j,e,t);assert.equal((await runQueuedJob(job,deps)).status,'needs_review_unconfirmed');});

test('clock rollback after execution starts never confirms completion or writes a backwards transition',async()=>{
 const {deps,calls,setClock}=fixture();
 const read=deps.read,execute=deps.executeAndRecord;
 deps.read=async()=>{setClock(2000);return read();};
 deps.executeAndRecord=async j=>{const r=await execute(j);setClock(1500);return r;};
 assert.equal((await runQueuedJob(job,deps)).status,'needs_review_unconfirmed');
 assert.equal(calls.at(-1),'execute');assert.ok(!calls.includes('complete'));assert.ok(!calls.includes('fail'));
});
test('unreadable clock before dispatch cannot be retried into a terminal write',async()=>{
 const {deps,calls}=fixture();let reads=0;
 deps.now=()=>{reads++;if(reads===3)throw Error('clock offline');return 1000;};
 assert.equal((await runQueuedJob(job,deps)).status,'needs_review_unconfirmed');
 assert.equal(reads,3);assert.deepEqual(calls,['claim','claim','execute']);
});
test('valid forward clock allows receipt settlement after dispatch budget but before lease expiry',async()=>{
 const {deps,calls,setClock}=fixture();const execute=deps.executeAndRecord;
 deps.executeAndRecord=async j=>{const receipt=await execute(j);setClock(3000);return receipt;};
 assert.equal((await runQueuedJob(job,deps,{dispatchDeadline:2000})).status,'completed');
 assert.equal(calls.at(-1),'complete');
});

test('worker rejects inherited or accessor-backed candidate fields without invoking dependencies',async()=>{
 const {deps,calls}=fixture();
 let reads=0;
 const getter={...job};Object.defineProperty(getter,'tool',{enumerable:true,get(){reads++;return job.tool;}});
 for(const value of [Object.create(job),getter,Array.from(Object.values(job))]){
   assert.equal((await runQueuedJob(value,deps)).status,'invalid_candidate');
 }
 assert.equal(reads,0);assert.deepEqual(calls,[]);
});
test('worker does not accept inherited or accessor-backed claim and fresh-read receipts',async()=>{
 let reads=0;
 for(const phase of ['claim','read']){
   const {deps,calls}=fixture(),persist=deps.persist,read=deps.read;
   const disguise=row=>{const value={...row};Object.defineProperty(value,'version',{enumerable:true,get(){reads++;return row.version;}});return value;};
   if(phase==='claim')deps.persist=async(...args)=>disguise(await persist(...args));
   else deps.read=async()=>Object.create(await read());
   const result=await runQueuedJob(job,deps);
   assert.equal(result.status,phase==='claim'?'claim_unconfirmed':'needs_review_unconfirmed');
   assert.ok(!calls.includes('complete'));assert.notEqual(calls.filter(c=>c==='execute').length,2);
 }
 assert.equal(reads,0);
});
test('result and terminal receipts require explicit data fields before reporting completion',async()=>{
 let reads=0;
 for(const phase of ['result','terminal']){
   const {deps,calls}=fixture(),execute=deps.executeAndRecord,persist=deps.persist;
   if(phase==='result')deps.executeAndRecord=async j=>{const value=await execute(j);Object.defineProperty(value,'recorded',{enumerable:true,get(){reads++;return true;}});return value;};
   else deps.persist=async(j,event,at)=>{const saved=await persist(j,event,at);return event.type==='complete'?Object.create(saved):saved;};
   assert.equal((await runQueuedJob(job,deps)).status,phase==='result'?'needs_review':'needs_review_unconfirmed');
   assert.equal(calls.at(-1),phase==='result'?'fail':'complete');
 }
 assert.equal(reads,0);
});
