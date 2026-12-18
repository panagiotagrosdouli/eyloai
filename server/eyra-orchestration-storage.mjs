// Staging-only storage contract for immutable read-only orchestration plans.
// Not wired to a public API, scheduler or worker. A saved plan is not approval.
import { validateOrchestrationPlan } from './eyra-orchestration-policy.mjs';
import { prepareOrchestrationCheckpoint, reconcileOrchestrationCheckpoint } from './eyra-orchestration-checkpoint.mjs';
import { UUID } from './eyra-run-ledger.mjs';
import { reconcileOrchestrationQueueProgress } from './eyra-orchestration-queue-progress.mjs';

const TABLE='eyra_orchestration_plans';
const FIELDS='user_id,plan_id,plan_hash,plan_input';
function owner(identity){
  if(typeof identity?.user?.id!=='string'||!UUID.test(identity.user.id)||typeof identity.serverKey!=='string'||!identity.serverKey||typeof identity.supabaseUrl!=='string'||!identity.supabaseUrl)throw Error('ORCHESTRATION_IDENTITY_REQUIRED');
  return identity.user.id.toLowerCase();
}
function canonicalInput(ownerId,input){
  const plan=validateOrchestrationPlan(ownerId,input);
  return {planId:plan.planId,steps:plan.steps.map(({stepId,requestId,role,dependsOn})=>({stepId,requestId,role,dependsOn}))};
}
function rowFor(ownerId,input){
  const canonical=canonicalInput(ownerId,input);
  const manifest=prepareOrchestrationCheckpoint(ownerId,canonical);
  return {user_id:ownerId,plan_id:manifest.planId,plan_hash:manifest.planHash,plan_input:canonical};
}
function verifyRow(row,ownerId,planId){
  if(!row||typeof row!=='object'||Array.isArray(row)||row.user_id!==ownerId||row.plan_id!==planId||typeof row.plan_hash!=='string'||!/^[a-f0-9]{64}$/.test(row.plan_hash))throw Error('ORCHESTRATION_INVALID_RECEIPT');
  let expected;
  try{expected=rowFor(ownerId,row.plan_input);}catch{throw Error('ORCHESTRATION_INVALID_RECEIPT');}
  if(expected.plan_id!==planId||expected.plan_hash!==row.plan_hash)throw Error('ORCHESTRATION_INVALID_RECEIPT');
  return expected;
}
async function request(identity,method,params,body,rpc=null){
  owner(identity);
  if(process.env.EYRA_ORCHESTRATION_STORAGE_ENABLED!=='true')throw Error('ORCHESTRATION_STORAGE_DISABLED');
  const url=new URL(identity.supabaseUrl+'/rest/v1/'+(rpc?'rpc/'+rpc:TABLE));
  for(const [key,value] of Object.entries(params))url.searchParams.set(key,value);
  const key=identity.serverKey;
  const response=await fetch(url,{method,headers:{apikey:key,accept:'application/json','content-type':'application/json',
    ...(key.startsWith('sb_')?{}:{authorization:'Bearer '+key}),
    ...(method==='POST'&&!rpc?{prefer:'resolution=ignore-duplicates,return=representation'}:{})},
    ...(body===undefined?{}:{body:JSON.stringify(body)}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error('ORCHESTRATION_STORAGE_UNAVAILABLE');
  const rows=await response.json();
  if(!rpc&&!Array.isArray(rows))throw Error('ORCHESTRATION_INVALID_RECEIPT');
  return rows;
}
/** Insert once, never overwrite. Duplicates or uncertain results require an explicit read. */
export async function insertOrchestrationPlan(identity,input){
  const ownerId=owner(identity);
  const expected=rowFor(ownerId,input);
  const rows=await request(identity,'POST',{on_conflict:'user_id,plan_id',select:FIELDS},expected);
  if(rows.length!==1)throw Error('ORCHESTRATION_WRITE_UNCONFIRMED');
  const actual=verifyRow(rows[0],ownerId,expected.plan_id);
  if(actual.plan_hash!==expected.plan_hash)throw Error('ORCHESTRATION_WRITE_UNCONFIRMED');
  return actual;
}
/** Return validated immutable input and fingerprint, not a dispatch capability. */
export async function readOrchestrationPlan(identity,planId){
  const ownerId=owner(identity);
  if(typeof planId!=='string'||!UUID.test(planId))throw Error('ORCHESTRATION_INVALID_ID');
  const id=planId.toLowerCase();
  const rows=await request(identity,'GET',{user_id:'eq.'+ownerId,plan_id:'eq.'+id,select:FIELDS,limit:'2'});
  if(rows.length===0)return null;
  if(rows.length!==1)throw Error('ORCHESTRATION_INVALID_RECEIPT');
  return verifyRow(rows[0],ownerId,id);
}

/** Advisory progress only. The existing run history permits deletion, so even
 * an atomic snapshot cannot establish that an absent step was never executed.
 * Never expose approval candidates or automatically reserve/replay work.
 */
export async function readOrchestrationProgress(identity,planId,expectedPlanHash){
  const ownerId=owner(identity);
  if(typeof planId!=='string'||!UUID.test(planId)||typeof expectedPlanHash!=='string'||!/^[a-f0-9]{64}$/.test(expectedPlanHash))throw Error('ORCHESTRATION_INVALID_ID');
  const id=planId.toLowerCase();
  const data=await request(identity,'POST',{}, {p_owner:ownerId,p_plan_id:id,p_plan_hash:expectedPlanHash},'eyra_orchestration_snapshot');
  if(!data||typeof data!=='object'||Array.isArray(data))throw Error('ORCHESTRATION_INVALID_RECEIPT');
  const plan=verifyRow(data.plan,ownerId,id);
  if(plan.plan_hash!==expectedPlanHash)throw Error('ORCHESTRATION_INVALID_RECEIPT');
  const progress=reconcileOrchestrationCheckpoint(ownerId,plan.plan_input,expectedPlanHash,{runs:data.runs,actions:data.actions});
  const observed=new Set([...progress.completed,...progress.running,...progress.needsReview]);
  const unobserved=plan.plan_input.steps.filter(step=>!observed.has(step.stepId)).map(step=>step.stepId);
  // Static waves describe planning, not evidence that an unobserved step never ran.
  const manifest=prepareOrchestrationCheckpoint(ownerId,plan.plan_input);
  const completed=new Set(progress.completed), running=new Set(progress.running), review=new Set(progress.needsReview);
  const dependencyWaves=manifest.dependencyWaves.map(wave=>wave.map(stepId=>({
    stepId,state:completed.has(stepId)?'completed':running.has(stepId)?'running':review.has(stepId)?'needs_review':'unobserved'
  })));
  return {planId:id,planHash:expectedPlanHash,status:progress.status,completed:progress.completed,running:progress.running,needsReview:progress.needsReview,unobserved,dependencyWaves,dispatchAllowed:false};
}

/** Staging-only joint snapshot. No public API or dispatch permission. */
export async function readOrchestrationQueueProgress(identity,planId,expectedPlanHash){
  const ownerId=owner(identity);
  if(typeof planId!=='string'||!UUID.test(planId)||typeof expectedPlanHash!=='string'||!/^[a-f0-9]{64}$/.test(expectedPlanHash))throw Error('ORCHESTRATION_INVALID_ID');
  if(process.env.EYRA_QUEUE_STORAGE_ENABLED!=='true')throw Error('QUEUE_STORAGE_DISABLED');
  const id=planId.toLowerCase();
  const data=await request(identity,'POST',{}, {p_owner:ownerId,p_plan_id:id,p_plan_hash:expectedPlanHash},'eyra_orchestration_queue_snapshot');
  if(!data||typeof data!=='object'||Array.isArray(data))throw Error('ORCHESTRATION_INVALID_RECEIPT');
  const plan=verifyRow(data.plan,ownerId,id);
  if(plan.plan_hash!==expectedPlanHash)throw Error('ORCHESTRATION_INVALID_RECEIPT');
  return reconcileOrchestrationQueueProgress(ownerId,plan.plan_input,expectedPlanHash,{runs:data.runs,actions:data.actions,queue:data.queue});
}
