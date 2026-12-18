// Advisory cross-ledger projection. Caller supplies a trusted owner-scoped
// consistent snapshot; no storage, approval, replay or dispatch capability.
import { prepareOrchestrationCheckpoint, reconcileOrchestrationCheckpoint } from './eyra-orchestration-checkpoint.mjs';
import { UUID } from './eyra-run-ledger.mjs';

const fields=['ownerId','requestId','tool','notBefore','status','version','leaseId','leaseUntil'];
const versions={awaiting_approval:[0],queued:[1],running:[2],completed:[3],cancelled:[1,2],needs_review:[3]};
const safeTime=v=>Number.isSafeInteger(v)&&v>=0;
function own(v,k){const d=Object.getOwnPropertyDescriptor(v,k);return Boolean(d?.enumerable&&Object.hasOwn(d,'value'));}
function record(v,keys){return Boolean(v&&typeof v==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(v))&&keys.every(k=>own(v,k)));}
function id(v){return typeof v==='string'&&UUID.test(v)&&v===v.toLowerCase();}

/** Join observed queue state with exact plan-bound run and action receipts.
 * Only matching terminal evidence counts as completed. Missing evidence is
 * never proof of nonexecution. The projection cannot grant permission.
 */
export function reconcileOrchestrationQueueProgress(ownerId,input,expectedPlanHash,snapshot){
  const manifest=prepareOrchestrationCheckpoint(ownerId,input);
  if(manifest.planHash!==expectedPlanHash)throw Error('PLAN_HASH_MISMATCH');
  if(!record(snapshot,['runs','actions','queue']))throw Error('INVALID_QUEUE_SNAPSHOT');
  const ledger=reconcileOrchestrationCheckpoint(ownerId,input,expectedPlanHash,{runs:snapshot.runs,actions:snapshot.actions});
  const rows=snapshot.queue;
  if(!Array.isArray(rows)||rows.length>manifest.steps.length||Reflect.ownKeys(rows).length!==rows.length+1)throw Error('INVALID_QUEUE_SNAPSHOT');
  const expected=new Map(manifest.steps.map(s=>[s.requestId,s])), byStep=new Map();
  for(let i=0;i<rows.length;i++){
    if(!own(rows,String(i))||!record(rows[i],fields))throw Error('INVALID_QUEUE_RECEIPT');
    const q=rows[i],step=expected.get(q.requestId);
    if(!step||q.ownerId!==manifest.ownerId||q.tool!==step.tool||byStep.has(step.stepId)
      ||!safeTime(q.notBefore)||typeof q.status!=='string'||!Object.hasOwn(versions,q.status)||!versions[q.status].includes(q.version)
      ||(q.status==='running'?(!id(q.leaseId)||!safeTime(q.leaseUntil)||q.leaseUntil<=q.notBefore):(q.leaseId!==null||q.leaseUntil!==null)))throw Error('INVALID_QUEUE_RECEIPT');
    byStep.set(step.stepId,q.status);
  }
  const done=new Set(ledger.completed), running=new Set(ledger.running), review=new Set(ledger.needsReview);
  const state=new Map(manifest.steps.map(s=>{
    const q=byStep.get(s.stepId);
    let status='unobserved';
    if(review.has(s.stepId)||q==='needs_review'||q==='cancelled')status='needs_review';
    else if(done.has(s.stepId)&&q==='completed')status='completed';
    else if(done.has(s.stepId)||q==='completed')status='needs_review';
    else if(running.has(s.stepId)&&q!=='running')status='needs_review';
    else if(q==='running')status='running';
    else if(q==='queued'||q==='awaiting_approval')status=q;
    return [s.stepId,status];
  }));
  // Queue-only completion can never unlock a dependent step.
  for(const s of manifest.steps){
    if(['queued','running','completed'].includes(state.get(s.stepId))&&s.dependsOn.some(d=>state.get(d)!=='completed'))state.set(s.stepId,'needs_review');
  }
  // Propagate dependency uncertainty through arbitrarily ordered DAGs.
  for(const wave of manifest.dependencyWaves)for(const stepId of wave){
    const s=manifest.steps.find(x=>x.stepId===stepId);
    if(['queued','running','completed'].includes(state.get(stepId))&&s.dependsOn.some(d=>state.get(d)!=='completed'))state.set(stepId,'needs_review');
  }
  const dependencyWaves=manifest.dependencyWaves.map(w=>w.map(stepId=>({stepId,state:state.get(stepId)})));
  const statuses=[...state.values()];
  return {planId:manifest.planId,planHash:manifest.planHash,status:statuses.includes('needs_review')?'needs_review':statuses.every(s=>s==='completed')?'completed':'pending',dependencyWaves,dispatchAllowed:false};
}
