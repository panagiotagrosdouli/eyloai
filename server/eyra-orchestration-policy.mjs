// Pure orchestration policy only; never authenticates, approves, persists or dispatches.
// Host must bind immutable reviewed plans to actual owner-scoped durable receipts.
// A calculated ready step is only a candidate for explicit user approval.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const roles=Object.freeze({"projects":"project.list","tasks":"tasks.list","calendar":"calendar.list_events","library":"library.list_papers"});
const states=new Set(["awaiting_approval","queued","running","completed","cancelled","needs_review"]);
function ownData(v,key){const d=Object.getOwnPropertyDescriptor(v,key);return !!d&&d.enumerable&&Object.hasOwn(d,'value');}
function exactKeys(v,keys){
  if(!v||typeof v!=='object'||![Object.prototype,null].includes(Object.getPrototypeOf(v)))return false;
  const expected=keys.split(',');
  return Reflect.ownKeys(v).length===expected.length&&expected.every(key=>ownData(v,key));
}
function denseArray(v,min,max){
  if(!Array.isArray(v)||v.length<min||v.length>max||Reflect.ownKeys(v).length!==v.length+1)return false;
  for(let i=0;i<v.length;i++)if(!ownData(v,String(i)))return false;
  return true;
}
function id(v){if(typeof v!=='string'||!uuid.test(v))throw Error('INVALID_ID');return v.toLowerCase();}
export function validateOrchestrationPlan(ownerId,input){
  const owner=id(ownerId);
  if(!exactKeys(input,'planId,steps')||!denseArray(input.steps,1,8))throw Error('INVALID_PLAN');
  const planId=id(input.planId),seen=new Set(),requests=new Set();
  const steps=input.steps.map(s=>{
    if(!exactKeys(s,'dependsOn,requestId,role,stepId')||typeof s.stepId!=='string'||!/^[a-z][a-z0-9_-]{0,31}$/.test(s.stepId)||seen.has(s.stepId)||typeof s.role!=='string'||!Object.hasOwn(roles,s.role)||!denseArray(s.dependsOn,0,7))throw Error('INVALID_STEP');
    const requestId=id(s.requestId);
    if(requests.has(requestId))throw Error('DUPLICATE_REQUEST');
    if(s.dependsOn.some(d=>typeof d!=='string'||!/^[a-z][a-z0-9_-]{0,31}$/.test(d))||new Set(s.dependsOn).size!==s.dependsOn.length)throw Error('INVALID_DEPENDENCY');
    seen.add(s.stepId);requests.add(requestId);
    return {stepId:s.stepId,requestId,role:s.role,tool:roles[s.role],dependsOn:[...s.dependsOn]};
  });
  const map=new Map(steps.map(s=>[s.stepId,s])),visiting=new Set(),visited=new Set();
  function visit(key){
    if(visiting.has(key))throw Error('CYCLIC_PLAN');
    if(visited.has(key))return;
    if(!map.has(key))throw Error('UNKNOWN_DEPENDENCY');
    visiting.add(key);for(const d of map.get(key).dependsOn)visit(d);visiting.delete(key);visited.add(key);
  }
  for(const s of steps)visit(s.stepId);
  return {ownerId:owner,planId,steps};
}
export function assessOrchestration(ownerId,input,receipts){
  const plan=validateOrchestrationPlan(ownerId,input);
  if(!denseArray(receipts,0,plan.steps.length))throw Error('INVALID_RECEIPTS');
  const byRequest=new Map(plan.steps.map(s=>[s.requestId,s])),byStep=new Map();
  for(const r of receipts){
    if(!exactKeys(r,'ownerId,requestId,status,tool,version')||r.ownerId!==plan.ownerId||!byRequest.has(r.requestId)||!states.has(r.status)||!Number.isSafeInteger(r.version)||r.version<0)throw Error('INVALID_RECEIPT');
    const step=byRequest.get(r.requestId);
    if(r.tool!==step.tool||byStep.has(step.stepId)||(r.status==='completed'&&r.version<3))throw Error('INVALID_RECEIPT');
    byStep.set(step.stepId,r.status);
  }
  // Existing work with incomplete dependencies cannot be considered verified.
  for(const step of plan.steps){
    if(['queued','running','completed'].includes(byStep.get(step.stepId))&&step.dependsOn.some(d=>byStep.get(d)!=='completed'))throw Error('DEPENDENCY_STATE_CONFLICT');
  }
  const done=plan.steps.filter(s=>byStep.get(s.stepId)==='completed').map(s=>s.stepId);
  const review=plan.steps.filter(s=>['cancelled','needs_review'].includes(byStep.get(s.stepId))).map(s=>s.stepId);
  // No automatic approval/dispatch. Once any step is uncertain, halt new suggestions.
  const ready=review.length?[]:plan.steps.filter(s=>!byStep.has(s.stepId)&&s.dependsOn.every(d=>byStep.get(d)==='completed')).map(s=>s.stepId);
  return {status:review.length?'needs_review':done.length===plan.steps.length?'completed':'pending',completed:done,needsReview:review,readyForApproval:ready};
}
