import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareOrchestrationQueueDrafts } from '../server/eyra-orchestration-queue-drafts.mjs';
import { prepareOrchestrationCheckpoint } from '../server/eyra-orchestration-checkpoint.mjs';
import { transitionQueueIntent } from '../server/eyra-queue-policy.mjs';

const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const id=n=>'bbbbbbbb-bbbb-4bbb-8bbb-'+String(n).padStart(12,'0');
const now=1000;
const plan=()=>({planId:id(100),steps:[
 {stepId:'tasks',requestId:id(1),role:'tasks',dependsOn:['calendar','library']},
 {stepId:'projects',requestId:id(2),role:'projects',dependsOn:[]},
 {stepId:'calendar',requestId:id(3),role:'calendar',dependsOn:['projects']},
 {stepId:'library',requestId:id(4),role:'library',dependsOn:[]},
]});
test('shared checkpoint derives exact queue drafts for four coordinated read-only roles',()=>{
 const input=plan(),manifest=prepareOrchestrationCheckpoint(owner,input);
 const result=prepareOrchestrationQueueDrafts(owner,input,manifest.planHash,now,now);
 assert.deepEqual(result.waves.map(w=>w.map(s=>s.stepId)),[['projects','library'],['calendar'],['tasks']]);
 assert.equal(result.kind,'advisory_queue_drafts');
 assert.equal(result.persisted,false);assert.equal(result.dispatchAllowed,false);
 for(const draft of result.waves.flat()){
   const step=manifest.steps.find(s=>s.stepId===draft.stepId);
   assert.deepEqual(draft.dependsOn,step.dependsOn);
   assert.equal(draft.requestHash,step.requestHash);
   assert.deepEqual(draft.intent,{ownerId:owner,requestId:step.requestId,tool:step.tool,notBefore:now,status:'awaiting_approval',version:0,leaseId:null,leaseUntil:null});
   assert.throws(()=>transitionQueueIntent(draft.intent,{type:'claim',ownerId:owner,expectedVersion:0,leaseId:id(200),leaseUntil:2000},now),/INVALID_TRANSITION/);
 }
});
test('foreign owner, changed dependency, tool, or request cannot reuse reviewed hash',()=>{
 const input=plan(),hash=prepareOrchestrationCheckpoint(owner,input).planHash;
 assert.throws(()=>prepareOrchestrationQueueDrafts(id(90),input,hash,now,now),/PLAN_HASH_MISMATCH/);
 for(const mutate of [p=>p.steps[0].dependsOn=['library'],p=>p.steps[0].role='library',p=>p.steps[0].requestId=id(77)]){
   const changed=plan();mutate(changed);
   assert.throws(()=>prepareOrchestrationQueueDrafts(owner,changed,hash,now,now),/PLAN_HASH_MISMATCH/);
 }
});
test('draft preparation rejects invalid schedules and cyclic plans without altering input',()=>{
 const input=plan(),copy=structuredClone(input),hash=prepareOrchestrationCheckpoint(owner,input).planHash;
 for(const when of [now-1,now+8*86400000])assert.throws(()=>prepareOrchestrationQueueDrafts(owner,input,hash,when,now),/SCHEDULE_OUT_OF_RANGE/);
 assert.deepEqual(input,copy);
 input.steps[1].dependsOn=['tasks'];
 assert.throws(()=>prepareOrchestrationQueueDrafts(owner,input,hash,now,now),/CYCLIC_PLAN/);
});
