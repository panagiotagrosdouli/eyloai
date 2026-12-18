import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareOrchestrationCheckpoint } from '../server/eyra-orchestration-checkpoint.mjs';
import { prepareOrchestrationQueueDrafts } from '../server/eyra-orchestration-queue-drafts.mjs';
import { reconcileOrchestrationQueueProgress } from '../server/eyra-orchestration-queue-progress.mjs';
import { runQueuedJob } from '../server/eyra-queue-worker.mjs';
import { transitionQueueIntent } from '../server/eyra-queue-policy.mjs';
const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const id=n=>'bbbbbbbb-bbbb-4bbb-8bbb-'+String(n).padStart(12,'0');
const now=1000;
const plan={planId:id(100),steps:[
 {stepId:'tasks',requestId:id(1),role:'tasks',dependsOn:['calendar','library']},
 {stepId:'projects',requestId:id(2),role:'projects',dependsOn:[]},
 {stepId:'calendar',requestId:id(3),role:'calendar',dependsOn:['projects']},
 {stepId:'library',requestId:id(4),role:'library',dependsOn:[]},
]};
const m=prepareOrchestrationCheckpoint(owner,plan);
const draft=prepareOrchestrationQueueDrafts(owner,plan,m.planHash,now,now);
const step=name=>m.steps.find(s=>s.stepId===name);
const job=name=>draft.waves.flat().find(s=>s.stepId===name).intent;
const project=(queue=[],runs=[],actions=[])=>reconcileOrchestrationQueueProgress(owner,plan,m.planHash,{queue,runs,actions});
const receipts=name=>{
 const s=step(name),i=m.steps.indexOf(s);
 const run={id:id(20+i),user_id:owner,request_id:s.requestId,request_hash:s.requestHash,status:'completed',response_text:'private content'};
 return {run,action:{id:id(30+i),run_id:run.id,user_id:owner,call_id:s.callId,tool_name:s.tool,arguments_hash:s.argumentsHash,status:'succeeded',outcome:{private:'secret'}}};
};
const complete=name=>({...job(name),status:'completed',version:3});
test('queue alone, missing history or ledger alone never certifies completion',()=>{
 const r=receipts('projects');
 for(const p of [project([complete('projects')]),project([],[r.run],[r.action]),project([complete('projects')],[r.run],[])]){
   assert.equal(p.status,'needs_review');assert.equal(p.dispatchAllowed,false);
   assert.deepEqual(p.dependencyWaves[0][0],{stepId:'projects',state:'needs_review'});
 }
 assert.equal(project().status,'pending');
});
test('valid cross-ledger completion requires both exact receipts and all prerequisites',()=>{
 const roots=['projects','library','calendar','tasks'];
 const evidence=roots.map(receipts);
 const p=project(roots.map(complete),evidence.map(r=>r.run),evidence.map(r=>r.action));
 assert.equal(p.status,'completed');assert.equal(p.dispatchAllowed,false);
 assert.doesNotMatch(JSON.stringify(p),/private|secret/);
 const missing=project(roots.filter(x=>x!=='projects').map(complete),evidence.map(r=>r.run),evidence.map(r=>r.action));
 assert.equal(missing.status,'needs_review');
 assert.deepEqual(missing.dependencyWaves[2],[{stepId:'tasks',state:'needs_review'}]);
});
test('foreign, duplicate, malformed and accessor-backed queue receipts fail closed',()=>{
 let touched=0;const accessor={...job('projects')};Object.defineProperty(accessor,'status',{enumerable:true,get(){touched++;return 'awaiting_approval';}});
 for(const rows of [[{...job('projects'),ownerId:id(99)}],[job('projects'),job('projects')],[{...job('projects'),tool:'tasks.list'}],[{...job('projects'),status:'completed',version:0}],[accessor],Array(1)]){
  assert.throws(()=>project(rows),/INVALID_QUEUE_/);
 }
 assert.equal(touched,0);
});
test('existing worker and checkpoint compose in a synthetic four-role execution fixture',async()=>{
 const jobs=new Map(draft.waves.flat().map(s=>[s.intent.requestId,s.intent]));
 const runs=[],actions=[],executed=[];
 const progress=()=>project([...jobs.values()],runs,actions);
 const done=()=>new Set(progress().dependencyWaves.flat().filter(s=>s.state==='completed').map(s=>s.stepId));
 let serial=200;
 for(const wave of draft.waves){
  for(const d of wave){
   assert.ok(d.dependsOn.every(dep=>done().has(dep)));
   const j=jobs.get(d.intent.requestId);
   jobs.set(j.requestId,transitionQueueIntent(j,{ownerId:owner,expectedVersion:j.version,type:'approve'},now));
  }
  const results=await Promise.all(wave.map(d=>runQueuedJob(jobs.get(d.intent.requestId),{
   now:()=>now,newLeaseId:()=>id(++serial),
   authorize:async()=>d.dependsOn.every(dep=>done().has(dep)),
   persist:async(current,event,at)=>{
    assert.deepEqual(jobs.get(current.requestId),current);
    const next=transitionQueueIntent(current,event,at);jobs.set(current.requestId,next);return next;
   },
   read:async(o,requestId)=>{assert.equal(o,owner);return jobs.get(requestId);},
   executeAndRecord:async active=>{
    executed.push(d.stepId);const r=receipts(d.stepId);runs.push(r.run);actions.push(r.action);
    return {ownerId:owner,requestId:active.requestId,version:active.version,leaseId:active.leaseId,recorded:true};
   }
  })));
  assert.ok(results.every(r=>r.status==='completed'));
 }
 assert.deepEqual(new Set(executed),new Set(['projects','library','calendar','tasks']));
 assert.equal(executed.length,4);assert.equal(progress().status,'completed');
});
