import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {insertOrchestrationPlan,readOrchestrationPlan} from '../server/eyra-orchestration-storage.mjs';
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
