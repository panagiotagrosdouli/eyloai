import test from 'node:test';
import assert from 'node:assert/strict';
import {runOwnerQueueTick} from '../server/eyra-queue-tick.mjs';
import {transitionQueueIntent} from '../server/eyra-queue-policy.mjs';
const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const id=n=>'bbbbbbbb-bbbb-4bbb-8bbb-'+String(n).padStart(12,'0');
const job=(n,notBefore=100)=>({ownerId:owner,requestId:id(n),tool:'library.list_papers',notBefore,status:'queued',version:1,leaseId:null,leaseUntil:null});
function fixture(rows){
 let now=1000,execs=[],claims=0;
 const jobs=new Map(rows.filter(Boolean).map(row=>[row.requestId,row]));
 const deps={now:()=>now,listDue:async(o,at,limit)=>{assert.equal(o,owner);assert.equal(at,1000);assert.ok(limit<=8);return rows;},worker:{
  newLeaseId:()=>id(100+(++claims)),
  authorize:async()=>true,
  persist:async(current,event,at)=>{const saved=transitionQueueIntent(jobs.get(current.requestId),event,at);jobs.set(current.requestId,saved);return saved;},
  read:async(o,r)=>{assert.equal(o,owner);return jobs.get(r);},
  executeAndRecord:async active=>{execs.push(active.requestId);return {ownerId:owner,requestId:active.requestId,version:active.version,leaseId:active.leaseId,recorded:true};},
 }};
 return {deps,jobs,execs,advance:v=>{now=v;},claims:()=>claims};
}
test('owner tick executes due jobs in deterministic order using existing claim and receipt protocol',async()=>{
 const f=fixture([job(2),job(3,50),job(1)]);
 const result=await runOwnerQueueTick(owner,f.deps);
 assert.equal(result.status,'tick_finished');
 assert.deepEqual(f.execs,[id(3),id(1),id(2)]);
 assert.ok([...f.jobs.values()].every(row=>row.status==='completed'));
 assert.deepEqual(result.receipts.map(row=>row.status),['completed','completed','completed']);
});
test('invalid due batch fails before any worker dispatch',async()=>{
 for(const rows of [[job(1),job(1)],[job(1),{...job(2),ownerId:id(99)}],[job(1),{...job(2),notBefore:1001}],[job(1),{...job(2),tool:'project.create'}],[job(1),{...job(2),status:'awaiting_approval'}],Array.from({length:6},(_,i)=>job(i+1))]){
  const f=fixture(rows);await assert.rejects(runOwnerQueueTick(owner,f.deps),/INVALID_DUE_BATCH/);assert.equal(f.claims(),0);assert.equal(f.execs.length,0);
 }
});
test('uncertain claim halts the tick and never replays or dispatches later jobs',async()=>{
 const f=fixture([job(1),job(2)]);
 const persist=f.deps.worker.persist;
 f.deps.worker.persist=async(...args)=>{await persist(...args);throw Error('lost receipt');};
 const result=await runOwnerQueueTick(owner,f.deps);
 assert.equal(result.status,'needs_review');assert.equal(result.remaining,1);
 assert.deepEqual(result.receipts,[{requestId:id(1),status:'claim_unconfirmed'}]);
 assert.equal(f.execs.length,0);assert.equal(f.jobs.get(id(2)).status,'queued');
});
test('tick checks time budget before each claim and does not retry completed work',async()=>{
 const f=fixture([job(1),job(2)]);
 const execute=f.deps.worker.executeAndRecord;
 f.deps.worker.executeAndRecord=async active=>{const r=await execute(active);f.advance(1002);return r;};
 const result=await runOwnerQueueTick(owner,f.deps,{budgetMs:2});
 assert.equal(result.status,'budget_reached');assert.equal(result.remaining,1);
 assert.deepEqual(f.execs,[id(1)]);
});

test('authorization delay exhausts dispatch budget before claim, leaving queued jobs unchanged',async()=>{
 const f=fixture([job(1),job(2)]);
 f.deps.worker.authorize=async()=>{f.advance(1002);return true;};
 const result=await runOwnerQueueTick(owner,f.deps,{budgetMs:2});
 assert.deepEqual(result,{status:'budget_reached',receipts:[],remaining:2});
 assert.equal(f.claims(),0);assert.equal(f.execs.length,0);
 assert.ok([...f.jobs.values()].every(row=>row.status==='queued'&&row.version===1));
});
test('post-claim delay exhausts dispatch budget, records review and prevents later dispatch',async()=>{
 const f=fixture([job(1),job(2)]);
 const read=f.deps.worker.read;
 f.deps.worker.read=async(...args)=>{const saved=await read(...args);f.advance(1002);return saved;};
 const result=await runOwnerQueueTick(owner,f.deps,{budgetMs:2});
 assert.equal(result.status,'needs_review');assert.equal(result.remaining,1);
 assert.deepEqual(result.receipts,[{requestId:id(1),status:'needs_review'}]);
 assert.equal(f.jobs.get(id(1)).status,'needs_review');
 assert.equal(f.jobs.get(id(2)).status,'queued');assert.equal(f.execs.length,0);
});
test('host execution deadline is capped by the tick budget while lease permits receipt settlement',async()=>{
 const f=fixture([job(1)]);
 const execute=f.deps.worker.executeAndRecord;
 f.deps.worker.executeAndRecord=async(active,{deadline})=>{
  assert.equal(deadline,1002);assert.equal(active.leaseUntil,61000);
  const receipt=await execute(active);f.advance(1002);return receipt;
 };
 const result=await runOwnerQueueTick(owner,f.deps,{budgetMs:2});
 assert.equal(result.status,'tick_finished');assert.equal(f.jobs.get(id(1)).status,'completed');
});

test('clock rollback after a completed worker halts later dispatch',async()=>{
 const f=fixture([job(1),job(2)]);
 const execute=f.deps.worker.executeAndRecord,persist=f.deps.worker.persist;
 f.deps.worker.executeAndRecord=async(...args)=>{const receipt=await execute(...args);f.advance(1500);return receipt;};
 f.deps.worker.persist=async(current,event,at)=>{const saved=await persist(current,event,at);if(event.type==='complete')f.advance(1100);return saved;};
 const result=await runOwnerQueueTick(owner,f.deps);
 assert.deepEqual(result,{status:'clock_unconfirmed',receipts:[{requestId:id(1),status:'completed'}],remaining:1});
 assert.deepEqual(f.execs,[id(1)]);
 assert.equal(f.claims(),1);
 assert.equal(f.jobs.get(id(2)).status,'queued');
});
test('rollback between tick and worker prevents any claim',async()=>{
 const f=fixture([job(1)]);
 const times=[1000,1200,1100];
 f.deps.now=()=>times.length?times.shift():1100;
 const result=await runOwnerQueueTick(owner,f.deps);
 assert.deepEqual(result,{status:'needs_review',receipts:[{requestId:id(1),status:'invalid_clock'}],remaining:0});
 assert.equal(f.claims(),0);
 assert.equal(f.execs.length,0);
 assert.equal(f.jobs.get(id(1)).status,'queued');
});
test('unreadable clock between jobs preserves completed receipts',async()=>{
 const f=fixture([job(1),job(2)]);
 let failed=false;
 const read=f.deps.now,persist=f.deps.worker.persist;
 f.deps.now=()=>{if(failed)throw Error('clock unavailable');return read();};
 f.deps.worker.persist=async(current,event,at)=>{const saved=await persist(current,event,at);if(event.type==='complete')failed=true;return saved;};
 const result=await runOwnerQueueTick(owner,f.deps);
 assert.deepEqual(result,{status:'clock_unconfirmed',receipts:[{requestId:id(1),status:'completed'}],remaining:1});
 assert.equal(f.claims(),1);
 assert.equal(f.jobs.get(id(2)).status,'queued');
});
