import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareOrchestrationCheckpoint, reconcileOrchestrationCheckpoint } from '../server/eyra-orchestration-checkpoint.mjs';
const owner = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const id = n => `bbbbbbbb-bbbb-4bbb-8bbb-${String(n).padStart(12, '0')}`;
const input = () => ({ planId:id(100), steps:[{stepId:'projects',requestId:id(1),role:'projects',dependsOn:[]},{stepId:'tasks',requestId:id(2),role:'tasks',dependsOn:['projects']},{stepId:'library',requestId:id(3),role:'library',dependsOn:[]}] });
const manifest = prepareOrchestrationCheckpoint(owner,input());
const step = n => manifest.steps[n-1];
const run = (n,status='completed') => ({ id:id(10+n),user_id:owner,request_id:step(n).requestId,request_hash:step(n).requestHash,status });
const action = (n,status='succeeded') => ({ id:id(20+n),run_id:id(10+n),user_id:owner,call_id:step(n).callId,tool_name:step(n).tool,arguments_hash:step(n).argumentsHash,status });
const check = (runs=[],actions=[]) => reconcileOrchestrationCheckpoint(owner,input(),manifest.planHash,{runs,actions});
test('plan identity and exact read-only requests have stable independent fingerprints',()=>{
 assert.deepEqual(prepareOrchestrationCheckpoint(owner,input()),manifest);
 assert.equal(new Set(manifest.steps.map(s=>s.requestHash)).size,3);
 assert.match(manifest.planHash,/^[a-f0-9]{64}$/);
 const changed=input();changed.steps[1].dependsOn=[];
 assert.notEqual(prepareOrchestrationCheckpoint(owner,changed).planHash,manifest.planHash);
 assert.throws(()=>reconcileOrchestrationCheckpoint(owner,changed,manifest.planHash,{runs:[],actions:[]}),/PLAN_HASH_MISMATCH/);
 assert.throws(()=>reconcileOrchestrationCheckpoint(id(99),input(),manifest.planHash,{runs:[],actions:[]}),/PLAN_HASH_MISMATCH/);
});
test('only root candidates are ready; existing runs are not suggested again',()=>{
 assert.deepEqual(check().readyForApproval,['projects','library']);
 const progress=check([run(1,'running')],[action(1,'started')]);
 assert.deepEqual(progress.running,['projects']);assert.deepEqual(progress.readyForApproval,['library']);
});
test('both terminal run and exact successful action are required to unlock dependent work',()=>{
 assert.deepEqual(check([run(1)],[action(1)]).readyForApproval,['tasks','library']);
 for(const a of [[],[action(1,'started')],[action(1,'failed')],[action(1,'needs_review')]]){
  const p=check([run(1)],a);assert.equal(p.status,'needs_review');assert.deepEqual(p.readyForApproval,[]);
 }
 assert.deepEqual(check([run(1,'running')],[action(1)]).completed,[]);
});
test('every unsuccessful terminal state halts any new approval suggestions',()=>{
 for(const status of ['partial','failed','cancelled','needs_review']){
  const p=check([run(1,status)],[action(1)]);assert.equal(p.status,'needs_review');assert.deepEqual(p.needsReview,['projects']);assert.deepEqual(p.readyForApproval,[]);
 }
 assert.equal(check([run(1,'running')],[action(1,'failed')]).status,'needs_review');
});
test('foreign, mismatched and duplicate run receipts fail closed',()=>{
 for(const rows of [[{...run(1),user_id:id(99)}],[{...run(1),request_hash:'a'.repeat(64)}],[{...run(1),request_id:id(90)}],[{...run(1),id:[id(11)]}],[run(1),run(1)],[run(1),{...run(3),id:run(1).id}],Array(1),[{...run(1),status:'unknown'}]]) assert.throws(()=>check(rows),/INVALID_RUN_RECEIPT|INVALID_LEDGER_SNAPSHOT/);
});
test('foreign, orphaned, mismatched and duplicated action receipts fail closed',()=>{
 for(const rows of [[{...action(1),user_id:id(99)}],[{...action(1),run_id:id(90)}],[{...action(1),tool_name:'project.create'}],[{...action(1),call_id:'different'}],[{...action(1),arguments_hash:'f'.repeat(64)}],[action(1),action(1)],[action(1),{...action(3),id:action(1).id}],Array(1),[{...action(1),status:'unknown'}]]) assert.throws(()=>check([run(1),run(3)],rows),/INVALID_ACTION_RECEIPT|INVALID_LEDGER_SNAPSHOT/);
});
test('completed or running work with unfulfilled prerequisites is inconsistent',()=>{
 for(const status of ['running','completed','failed']) assert.throws(()=>check([run(2,status)],[action(2)]),/DEPENDENCY_STATE_CONFLICT/);
});
test('all bound successful receipts finish plan without exposing response or action content',()=>{
 const p=check([1,2,3].map(n=>({...run(n),response_text:'private research'})),[1,2,3].map(n=>({...action(n),outcome:{secret:'private action'}})));
 assert.equal(p.status,'completed');assert.deepEqual(p.completed,['projects','tasks','library']);assert.deepEqual(p.readyForApproval,[]);assert.doesNotMatch(JSON.stringify(p),/private/);
});
test('missing or oversized snapshot cannot masquerade as an empty successful read',()=>{
 for(const snapshot of [null,{}, {runs:[],actions:null},{runs:Array(4).fill(run(1)),actions:[]}]) assert.throws(()=>reconcileOrchestrationCheckpoint(owner,input(),manifest.planHash,snapshot),/INVALID_LEDGER_SNAPSHOT/);
});

test('receipt fields must be explicit own data and getters cannot participate in reconciliation',()=>{
 let touched=0;
 const getterRun={...run(1)};
 Object.defineProperty(getterRun,'status',{enumerable:true,get(){touched++;return 'completed';}});
 const getterAction={...action(1)};
 Object.defineProperty(getterAction,'status',{enumerable:true,get(){touched++;return 'succeeded';}});
 assert.throws(()=>check([Object.create(run(1))],[action(1)]),/INVALID_RUN_RECEIPT/);
 assert.throws(()=>check([getterRun],[action(1)]),/INVALID_RUN_RECEIPT/);
 assert.throws(()=>check([run(1)],[Object.create(action(1))]),/INVALID_ACTION_RECEIPT/);
 assert.throws(()=>check([run(1)],[getterAction]),/INVALID_ACTION_RECEIPT/);
 const disguised=[];Object.defineProperty(disguised,'0',{enumerable:true,get(){touched++;return run(1);}});
 assert.throws(()=>check(disguised,[action(1)]),/INVALID_LEDGER_SNAPSHOT/);
 const snapshot={actions:[]};Object.defineProperty(snapshot,'runs',{enumerable:true,get(){touched++;return [];}});
 assert.throws(()=>reconcileOrchestrationCheckpoint(owner,input(),manifest.planHash,snapshot),/INVALID_LEDGER_SNAPSHOT/);
 assert.equal(touched,0);
});
test('extra receipt metadata does not leak or override the exact owner and tool binding',()=>{
 const r=check([Object.assign(Object.create(null),run(1),{response_text:'private'})],[Object.assign(Object.create(null),action(1),{outcome:{private:'secret'}})]);
 assert.deepEqual(r.completed,['projects']);
 assert.doesNotMatch(JSON.stringify(r),/private|secret/);
 const decorated=[run(1)];decorated.untrusted=true;
 assert.throws(()=>check(decorated,[action(1)]),/INVALID_LEDGER_SNAPSHOT/);
});

test('four coordinated workstreams join only after all prerequisite receipts are confirmed',()=>{
 const plan={planId:id(200),steps:[
  {stepId:'projects',requestId:id(201),role:'projects',dependsOn:[]},
  {stepId:'library',requestId:id(202),role:'library',dependsOn:[]},
  {stepId:'calendar',requestId:id(203),role:'calendar',dependsOn:['projects']},
  {stepId:'tasks',requestId:id(204),role:'tasks',dependsOn:['projects','library','calendar']},
 ]};
 const m=prepareOrchestrationCheckpoint(owner,plan);
 const r=(i,status='completed')=>({id:id(210+i),user_id:owner,request_id:m.steps[i].requestId,request_hash:m.steps[i].requestHash,status});
 const a=(i,status='succeeded')=>({id:id(220+i),run_id:id(210+i),user_id:owner,call_id:m.steps[i].callId,tool_name:m.steps[i].tool,arguments_hash:m.steps[i].argumentsHash,status});
 const progress=(runs=[],actions=[])=>reconcileOrchestrationCheckpoint(owner,plan,m.planHash,{runs,actions});
 assert.deepEqual(progress().readyForApproval,['projects','library']);
 assert.deepEqual(progress([r(0,'running'),r(1,'running')],[a(0,'started'),a(1,'started')]).running,['projects','library']);
 assert.deepEqual(progress([r(0),r(1,'running')],[a(0),a(1,'started')]).readyForApproval,['calendar']);
 assert.deepEqual(progress([r(0),r(1,'running'),r(2)],[a(0),a(1,'started'),a(2)]).readyForApproval,[]);
 assert.deepEqual(progress([r(0),r(1),r(2)],[a(0),a(1),a(2)]).readyForApproval,['tasks']);
 assert.equal(progress([r(0),r(1),r(2),r(3)],[a(0),a(1),a(2),a(3)]).status,'completed');
 const uncertain=progress([r(0),r(1,'failed'),r(2)],[a(0),a(1,'failed'),a(2)]);
 assert.equal(uncertain.status,'needs_review');assert.deepEqual(uncertain.readyForApproval,[]);
 assert.throws(()=>progress([r(0),r(2),r(3)],[a(0),a(2),a(3)]),/DEPENDENCY_STATE_CONFLICT/);
});
