// Dependency-injected worker contract only. Not connected to a timer, API or live tools.
// Host must supply trusted clock, fresh revocable grants, atomic storage, and
// owner-scoped bounded execution with durable result receipts. A final read
// cannot eliminate races with cancellation or revocation; no production activation.
const policyKeys=["ownerId","requestId","tool","notBefore","status","version","leaseId","leaseUntil"];
const allowed=new Set(["project.list","tasks.list","calendar.list_events","library.list_papers"]);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function ownData(value,key){
  const d=Object.getOwnPropertyDescriptor(value,key);
  return Boolean(d?.enumerable&&Object.hasOwn(d,'value'));
}
function hasData(value,keys){
  return Boolean(value&&typeof value==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(value))
    &&keys.every(key=>ownData(value,key)));
}
function sameJob(a,b){return hasData(a,policyKeys)&&!!b&&policyKeys.every(key=>a[key]===b[key]);}
// The current queue transition graph permits exactly one approval before claim.
// Do not contact authorization, storage or tools for impossible persisted states.
function validCandidate(job){return !!job&&typeof job.ownerId==='string'&&uuid.test(job.ownerId)&&job.ownerId===job.ownerId.toLowerCase()&&typeof job.requestId==='string'&&uuid.test(job.requestId)&&job.requestId===job.requestId.toLowerCase()&&allowed.has(job.tool)&&job.status==='queued'&&Number.isSafeInteger(job.notBefore)&&job.notBefore>=0&&job.version===1&&job.leaseId===null&&job.leaseUntil===null;}
function validTime(value){return Number.isSafeInteger(value)&&value>=0&&value<=Number.MAX_SAFE_INTEGER-60000;}
/** @param {any} candidate @param {any} deps @param {{dispatchDeadline?:number|null}} [options] */
export async function runQueuedJob(candidate,deps,{dispatchDeadline=null}={}){
  if(dispatchDeadline!==null&&(!Number.isSafeInteger(dispatchDeadline)||dispatchDeadline<0))return {status:'invalid_clock'};
  // Capture only the validated policy fields before calling any asynchronous dependency.
  if(!hasData(candidate,policyKeys))return {status:'invalid_candidate'};
  candidate=Object.fromEntries(policyKeys.map(key=>[key,candidate[key]]));
  if(!validCandidate(candidate))return {status:'invalid_candidate'};
  let now,claimTime,leaseId;
  // Preserve the most recent validated clock observation across async work.
  // A rollback or unreadable clock permanently invalidates this invocation.
  let lastTime=-1,clockFailed=false;
  function readClock(){
    if(clockFailed)throw Error('INVALID_CLOCK');
    try{
      const at=deps.now();
      if(!validTime(at)||at<lastTime)throw Error('INVALID_CLOCK');
      lastTime=at;
      return at;
    }catch(error){clockFailed=true;throw error;}
  }
  try{now=readClock();}catch{return {status:'invalid_clock'};}
  if(!validTime(now))return {status:'invalid_clock'};
  if(candidate.notBefore>now)return {status:'not_due'};
  if(dispatchDeadline!==null&&now>=dispatchDeadline)return {status:'budget_reached'};
  // Distinguish an unavailable authorization service from an explicit denial.
  try{
    if(await deps.authorize({...candidate},'claim')!==true)return {status:'not_authorized'};
  }catch{return {status:'authorization_unconfirmed'};}
  try{claimTime=readClock();}catch{return {status:'invalid_clock'};}
  if(!validTime(claimTime)||claimTime<now)return {status:'invalid_clock'};
  if(dispatchDeadline!==null&&claimTime>=dispatchDeadline)return {status:'budget_reached'};
  try{leaseId=deps.newLeaseId();}catch{return {status:'invalid_lease'};}
  if(typeof leaseId!=='string'||!uuid.test(leaseId))return {status:'invalid_lease'};
  const claim={type:'claim',ownerId:candidate.ownerId,expectedVersion:candidate.version,leaseId:leaseId.toLowerCase(),leaseUntil:claimTime+60000};
  const expected={...candidate,status:'running',version:candidate.version+1,leaseId:claim.leaseId,leaseUntil:claim.leaseUntil};
  let active;
  try{
    active=await deps.persist({...candidate},claim,claimTime);
    if(!sameJob(active,expected))return {status:'claim_unconfirmed'};
  }catch{return {status:'claim_unconfirmed'};}
  // Use only the independently calculated snapshot, never extra receipt fields.
  active=expected;
  async function finish(type){
    try{
      const at=readClock();
      if(!validTime(at)||at<claimTime||at>=active.leaseUntil)return {status:'needs_review_unconfirmed'};
      const receipt=await deps.persist({...active},{type,ownerId:active.ownerId,expectedVersion:active.version,leaseId:active.leaseId},at);
      const status=type==='complete'?'completed':'needs_review';
      const next={...active,status,version:active.version+1,leaseId:null,leaseUntil:null};
      return sameJob(receipt,next)?{status}:{status:'needs_review_unconfirmed'};
    }catch{return {status:'needs_review_unconfirmed'};}
  }
  try{
    if(await deps.authorize({...active},'execute')!==true)return finish('fail');
    const fresh=await deps.read(active.ownerId,active.requestId);
    if(!sameJob(fresh,active))return {status:'needs_review_unconfirmed'};
    const start=readClock();
    if(!validTime(start)||start<claimTime||start>=active.leaseUntil)return {status:'needs_review_unconfirmed'};
    // The host must enforce a deadline and owner-scoped read-only execution.
    // It must persist the result before returning this exact receipt.
    const deadline=dispatchDeadline===null?active.leaseUntil:Math.min(active.leaseUntil,dispatchDeadline);
    if(start>=deadline)return finish('fail');
    const receipt=await deps.executeAndRecord({...active},{deadline});
    if(!hasData(receipt,['ownerId','requestId','version','leaseId','recorded'])||receipt.ownerId!==active.ownerId||receipt.requestId!==active.requestId||receipt.version!==active.version||receipt.leaseId!==active.leaseId||receipt.recorded!==true)return finish('fail');
    return finish('complete');
  }catch{return finish('fail');}
}
