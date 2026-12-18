import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {insertOrchestrationPlan,readOrchestrationPlan,readOrchestrationProgress,readOrchestrationQueueProgress} from '../server/eyra-orchestration-storage.mjs';
import {prepareOrchestrationCheckpoint} from '../server/eyra-orchestration-checkpoint.mjs';
const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const planId='bbbbbbbb-bbbb-4bbb-8bbb-000000000001';
const input={planId,steps:[{stepId:'papers',requestId:'bbbbbbbb-bbbb-4bbb-8bbb-000000000002',role:'library',dependsOn:[]}]};
const identity={user:{id:owner},supabaseUrl:'https://fixture.supabase.co',serverKey:'sb_secret_fixture'};
const oldFlag=process.env.EYRA_ORCHESTRATION_STORAGE_ENABLED;
after(()=>{if(oldFlag===undefined)delete process.env.EYRA_ORCHESTRATION_STORAGE_ENABLED;else process.env.EYRA_ORCHESTRATION_STORAGE_ENABLED=oldFlag;});
const reply=rows=>Response.json(rows);
const manifest=prepareOrchestrationCheckpoint(owner,input);
const row={user_id:owner,plan_id:planId,plan_hash:manifest.planHash,plan_input:input};
test('storage is disabled by default and malformed identities never reach storage',async t=>{
 const prior=globalThis.fetch;t.after(()=>{globalThis.fetch=prior;});
 let calls=0;globalThis.fetch=async()=>{calls++;throw Error('unexpected network');};
 delete process.env.EYRA_ORCHESTRATION_STORAGE_ENABLED;
 await assert.rejects(insertOrchestrationPlan(identity,input),/STORAGE_DISABLED/);
 await assert.rejects(readOrchestrationPlan(identity,planId),/STORAGE_DISABLED/);
 process.env.EYRA_ORCHESTRATION_STORAGE_ENABLED='true';
 await assert.rejects(readOrchestrationPlan(identity,[planId]),/INVALID_ID/);
 await assert.rejects(insertOrchestrationPlan({...identity,user:{id:'invalid'}},input),/IDENTITY_REQUIRED/);
 assert.equal(calls,0);
});
test('insert binds the exact immutable manifest and reads revalidate canonical input after JSONB ordering',async t=>{
 const prior=globalThis.fetch;t.after(()=>{globalThis.fetch=prior;});
 process.env.EYRA_ORCHESTRATION_STORAGE_ENABLED='true';
 let inserts=0;
 globalThis.fetch=async(url,options)=>{
  const u=new URL(url);assert.equal(u.pathname,'/rest/v1/eyra_orchestration_plans');
  assert.equal(options.headers.apikey,'sb_secret_fixture');assert.equal(options.cache,'no-store');
  if(options.method==='POST'){
   assert.equal(u.searchParams.get('on_conflict'),'user_id,plan_id');
   assert.equal(options.headers.prefer,'resolution=ignore-duplicates,return=representation');
   assert.deepEqual(JSON.parse(options.body),row);return reply(++inserts===1?[row]:[]);
  }
  assert.equal(u.searchParams.get('user_id'),'eq.'+owner);
  assert.equal(u.searchParams.get('plan_id'),'eq.'+planId);
  return reply([{...row,plan_input:{steps:input.steps.map(s=>({role:s.role,dependsOn:s.dependsOn,requestId:s.requestId,stepId:s.stepId})),planId}}]);
 };
 assert.deepEqual(await insertOrchestrationPlan(identity,input),row);
 await assert.rejects(insertOrchestrationPlan(identity,input),/WRITE_UNCONFIRMED/);
 assert.deepEqual(await readOrchestrationPlan(identity,planId),row);
});
test('foreign, corrupt, duplicated and substituted plans cannot be accepted',async t=>{
 const prior=globalThis.fetch;t.after(()=>{globalThis.fetch=prior;});
 process.env.EYRA_ORCHESTRATION_STORAGE_ENABLED='true';
 for(const rows of [[null],[{...row,user_id:planId}],[{...row,plan_hash:'0'.repeat(64)}],[{...row,plan_input:{...input,steps:[{...input.steps[0],role:'tasks'}]}}],[row,row]]){
  globalThis.fetch=async()=>reply(rows);
  await assert.rejects(readOrchestrationPlan(identity,planId),/INVALID_RECEIPT/);
  await assert.rejects(insertOrchestrationPlan(identity,input),/INVALID_RECEIPT|WRITE_UNCONFIRMED/);
 }
 const alternate={...input,steps:[{...input.steps[0],role:'tasks'}]};
 globalThis.fetch=async()=>reply([{...row,plan_input:alternate,plan_hash:prepareOrchestrationCheckpoint(owner,alternate).planHash}]);
 await assert.rejects(insertOrchestrationPlan(identity,input),/WRITE_UNCONFIRMED/);
 globalThis.fetch=async()=>reply([]);
 assert.equal(await readOrchestrationPlan(identity,planId),null);
});

test('advisory snapshot binds independently expected hash and exact owner without exposing approval or results',async t=>{
 const prior=globalThis.fetch;t.after(()=>{globalThis.fetch=prior;});
 process.env.EYRA_ORCHESTRATION_STORAGE_ENABLED='true';
 const step=manifest.steps[0];
 const run={id:'cccccccc-cccc-4ccc-8ccc-000000000001',user_id:owner,request_id:step.requestId,request_hash:step.requestHash,status:'completed',response_text:'private research'};
 const action={id:'cccccccc-cccc-4ccc-8ccc-000000000002',run_id:run.id,user_id:owner,call_id:step.callId,tool_name:step.tool,arguments_hash:step.argumentsHash,status:'succeeded',outcome:{secret:'private outcome'}};
 let snapshot={plan:row,runs:[run],actions:[action]};
 globalThis.fetch=async(url,options)=>{
  assert.equal(new URL(url).pathname,'/rest/v1/rpc/eyra_orchestration_snapshot');
  assert.equal(options.method,'POST');
  assert.deepEqual(JSON.parse(options.body),{p_owner:owner,p_plan_id:planId,p_plan_hash:manifest.planHash});
  assert.equal(options.headers.prefer,undefined);
  return reply(snapshot);
 };
 const progress=await readOrchestrationProgress(identity,planId,manifest.planHash);
 assert.equal(progress.status,'completed');
 assert.deepEqual(progress.completed,['papers']);
 assert.equal(progress.dispatchAllowed,false);
 assert.equal('readyForApproval' in progress,false);
 assert.doesNotMatch(JSON.stringify(progress),/private/);
 snapshot={plan:row,runs:[],actions:[]};
 const missing=await readOrchestrationProgress(identity,planId,manifest.planHash);
 assert.deepEqual(missing.unobserved,['papers']);
 assert.equal(missing.dispatchAllowed,false);
 assert.equal('readyForApproval' in missing,false);
 for(const invalid of [null,{plan:{...row,user_id:planId},runs:[],actions:[]},{plan:{...row,plan_hash:'0'.repeat(64)},runs:[],actions:[]},{plan:row,runs:[run],actions:[action,action]},{plan:row,runs:[{...run,request_hash:'0'.repeat(64)}],actions:[]}]){
  snapshot=invalid;
  await assert.rejects(readOrchestrationProgress(identity,planId,manifest.planHash),/INVALID_/);
 }
});

test('all orchestration storage requests refuse redirects before sending privileged credentials onward',async t=>{
 const prior=globalThis.fetch;t.after(()=>{globalThis.fetch=prior;});
 process.env.EYRA_ORCHESTRATION_STORAGE_ENABLED='true';
 let calls=0;
 globalThis.fetch=async(url,options)=>{
  calls++;
  assert.equal(new URL(url).origin,'https://fixture.supabase.co');
  assert.equal(options.redirect,'error');
  return new Response(null,{status:307,headers:{location:'https://untrusted.example/'}});
 };
 await assert.rejects(insertOrchestrationPlan(identity,input),/STORAGE_UNAVAILABLE/);
 await assert.rejects(readOrchestrationPlan(identity,planId),/STORAGE_UNAVAILABLE/);
 await assert.rejects(readOrchestrationProgress(identity,planId,manifest.planHash),/STORAGE_UNAVAILABLE/);
 assert.equal(calls,3);
});

test('shared progress projects dependency waves from validated receipts without exposing dispatch candidates',async t=>{
 const prior=globalThis.fetch;t.after(()=>{globalThis.fetch=prior;});
 process.env.EYRA_ORCHESTRATION_STORAGE_ENABLED='true';
 const id=n=>'dddddddd-dddd-4ddd-8ddd-'+String(n).padStart(12,'0');
 const plan={planId:id(100),steps:[
  {stepId:'projects',requestId:id(1),role:'projects',dependsOn:[]},
  {stepId:'library',requestId:id(2),role:'library',dependsOn:[]},
  {stepId:'calendar',requestId:id(3),role:'calendar',dependsOn:['projects']},
  {stepId:'tasks',requestId:id(4),role:'tasks',dependsOn:['library','calendar']},
 ]};
 const m=prepareOrchestrationCheckpoint(owner,plan);
 const saved={user_id:owner,plan_id:plan.planId,plan_hash:m.planHash,plan_input:plan};
 const run=(i,status)=>({id:id(10+i),user_id:owner,request_id:m.steps[i].requestId,request_hash:m.steps[i].requestHash,status,response_text:'private text'});
 const action=(i,status)=>({id:id(20+i),run_id:id(10+i),user_id:owner,call_id:m.steps[i].callId,tool_name:m.steps[i].tool,arguments_hash:m.steps[i].argumentsHash,status,outcome:{secret:'private data'}});
 let snapshot={plan:saved,runs:[run(0,'completed'),run(1,'running'),run(2,'failed')],actions:[action(0,'succeeded'),action(1,'started'),action(2,'failed')]};
 globalThis.fetch=async()=>reply(snapshot);
 const result=await readOrchestrationProgress(identity,plan.planId,m.planHash);
 assert.equal(result.status,'needs_review');
 assert.deepEqual(result.dependencyWaves,[
  [{stepId:'projects',state:'completed'},{stepId:'library',state:'running'}],
  [{stepId:'calendar',state:'needs_review'}],[{stepId:'tasks',state:'unobserved'}]
 ]);
 assert.equal(result.dispatchAllowed,false);
 assert.equal('readyForApproval' in result,false);
 assert.doesNotMatch(JSON.stringify(result),/private|secret/);
 snapshot={plan:saved,runs:[],actions:[]};
 const missing=await readOrchestrationProgress(identity,plan.planId,m.planHash);
 assert.ok(missing.dependencyWaves.flat().every(s=>s.state==='unobserved'));
 assert.equal(missing.dispatchAllowed,false);
});

test('joint storage reads one owner-bound snapshot only when both features are enabled',async t=>{
 const prior=globalThis.fetch, flag=process.env.EYRA_QUEUE_STORAGE_ENABLED, orchestration=process.env.EYRA_ORCHESTRATION_STORAGE_ENABLED;
 t.after(()=>{globalThis.fetch=prior;for(const [k,v] of [['EYRA_QUEUE_STORAGE_ENABLED',flag],['EYRA_ORCHESTRATION_STORAGE_ENABLED',orchestration]]){if(v===undefined)delete process.env[k];else process.env[k]=v;}});
 let calls=0;
 const step=manifest.steps[0];
 const queue={ownerId:owner,requestId:step.requestId,tool:step.tool,notBefore:1000,status:'completed',version:3,leaseId:null,leaseUntil:null};
 const run={id:'cccccccc-cccc-4ccc-8ccc-000000000001',user_id:owner,request_id:step.requestId,request_hash:step.requestHash,status:'completed'};
 const action={id:'cccccccc-cccc-4ccc-8ccc-000000000002',run_id:run.id,user_id:owner,call_id:step.callId,tool_name:step.tool,arguments_hash:step.argumentsHash,status:'succeeded'};
 let snapshot={plan:row,runs:[run],actions:[action],queue:[queue]};
 globalThis.fetch=async(url,options)=>{
  calls++;assert.equal(new URL(url).pathname,'/rest/v1/rpc/eyra_orchestration_queue_snapshot');
  assert.equal(options.method,'POST');assert.equal(options.redirect,'error');
  assert.deepEqual(JSON.parse(options.body),{p_owner:owner,p_plan_id:planId,p_plan_hash:manifest.planHash});return reply(snapshot);
 };
 process.env.EYRA_ORCHESTRATION_STORAGE_ENABLED='true';delete process.env.EYRA_QUEUE_STORAGE_ENABLED;
 await assert.rejects(readOrchestrationQueueProgress(identity,planId,manifest.planHash),/QUEUE_STORAGE_DISABLED/);
 process.env.EYRA_QUEUE_STORAGE_ENABLED='true';delete process.env.EYRA_ORCHESTRATION_STORAGE_ENABLED;
 await assert.rejects(readOrchestrationQueueProgress(identity,planId,manifest.planHash),/ORCHESTRATION_STORAGE_DISABLED/);
 assert.equal(calls,0);
 process.env.EYRA_ORCHESTRATION_STORAGE_ENABLED='true';
 const result=await readOrchestrationQueueProgress(identity,planId,manifest.planHash);
 assert.equal(result.status,'completed');assert.equal(result.dispatchAllowed,false);assert.equal(calls,1);
 snapshot={...snapshot,queue:[]};
 assert.equal((await readOrchestrationQueueProgress(identity,planId,manifest.planHash)).status,'needs_review');
 snapshot={...snapshot,queue:[{...queue,ownerId:planId}]};
 await assert.rejects(readOrchestrationQueueProgress(identity,planId,manifest.planHash),/INVALID_QUEUE_RECEIPT/);
 snapshot=null;
 await assert.rejects(readOrchestrationQueueProgress(identity,planId,manifest.planHash),/INVALID_RECEIPT/);
});
