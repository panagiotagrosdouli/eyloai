import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareOrchestrationCheckpoint, reconcileOrchestrationCheckpoint } from '../server/eyra-orchestration-checkpoint.mjs';
import { requestFingerprint } from '../server/eyra-run-ledger.mjs';
import { validateOrchestrationPlan } from '../server/eyra-orchestration-policy.mjs';

const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const id=n=>`bbbbbbbb-bbbb-4bbb-8bbb-${String(n).padStart(12,'0')}`;
const plan=()=>({planId:id(100),steps:[
 {stepId:'tasks',requestId:id(1),role:'tasks',dependsOn:['calendar','library']},
 {stepId:'projects',requestId:id(2),role:'projects',dependsOn:[]},
 {stepId:'calendar',requestId:id(3),role:'calendar',dependsOn:['projects']},
 {stepId:'library',requestId:id(4),role:'library',dependsOn:[]},
]});

test('static dependency waves group independent work even when steps are out of topological order',()=>{
 const input=plan(), original=structuredClone(input);
 const manifest=prepareOrchestrationCheckpoint(owner,input);
 assert.deepEqual(manifest.dependencyWaves,[['projects','library'],['calendar'],['tasks']]);
 assert.deepEqual(input,original);
 assert.equal(manifest.planHash,requestFingerprint({kind:'eyra-orchestration-v1',...validateOrchestrationPlan(owner,input)}));
 assert.equal(manifest.steps.length,4);
 assert.deepEqual(reconcileOrchestrationCheckpoint(owner,input,manifest.planHash,{runs:[],actions:[]}).readyForApproval,['projects','library']);
});

test('dependency waves do not override invalid plans or actual execution receipts',()=>{
 const input=plan();input.steps[1].dependsOn=['tasks'];
 assert.throws(()=>prepareOrchestrationCheckpoint(owner,input),/CYCLIC_PLAN/);
 const valid=plan(), manifest=prepareOrchestrationCheckpoint(owner,valid), step=manifest.steps[1];
 const run={id:id(101),user_id:owner,request_id:step.requestId,request_hash:step.requestHash,status:'failed'};
 const progress=reconcileOrchestrationCheckpoint(owner,valid,manifest.planHash,{runs:[run],actions:[]});
 assert.equal(progress.status,'needs_review');
 assert.deepEqual(progress.readyForApproval,[]);
 assert.deepEqual(manifest.dependencyWaves,[['projects','library'],['calendar'],['tasks']]);
});

test('single-wave independent plans and a maximal dependency chain remain bounded',()=>{
 const independent=plan();for(const step of independent.steps)step.dependsOn=[];
 assert.deepEqual(prepareOrchestrationCheckpoint(owner,independent).dependencyWaves,[['tasks','projects','calendar','library']]);
 const steps=Array.from({length:8},(_,i)=>({stepId:'step'+i,requestId:id(20+i),role:'library',dependsOn:i?['step'+(i-1)]:[]}));
 const chain=prepareOrchestrationCheckpoint(owner,{planId:id(101),steps});
 assert.deepEqual(chain.dependencyWaves,steps.map(s=>[s.stepId]));
});
