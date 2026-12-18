// Pure policy for a future durable queue. No database or tool calls.
// Trusted server must bind owner, approval and worker identity, and atomically CAS
// the version in storage. Never treat a calculated transition as a saved receipt.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ALLOWED = new Set(["project.list","tasks.list","calendar.list_events","library.list_papers"]);
const MAX_DELAY = 7*24*60*60*1000, MAX_LEASE = 5*60*1000;
function requireUuid(value){if(typeof value!=='string'||!UUID.test(value))throw new Error('INVALID_ID');return value.toLowerCase();}
function time(value){if(!Number.isSafeInteger(value)||value<0)throw new Error('INVALID_TIME');return value;}
export function createQueueIntent(ownerId, request, now){
  const owner=requireUuid(ownerId); time(now);
  if(!request||typeof request!=='object'||Array.isArray(request)||Object.keys(request).sort().join(',')!=='notBefore,requestId,tool')throw new Error('INVALID_INTENT');
  const requestId=requireUuid(request.requestId);
  if(!ALLOWED.has(request.tool))throw new Error('TOOL_NOT_ALLOWED');
  const notBefore=time(request.notBefore);
  if(notBefore<now||notBefore-now>MAX_DELAY)throw new Error('SCHEDULE_OUT_OF_RANGE');
  return {ownerId:owner,requestId,tool:request.tool,notBefore,status:'awaiting_approval',version:0,leaseId:null,leaseUntil:null};
}
export function transitionQueueIntent(job,event,now){
  time(now);
  if(!job||!event||requireUuid(event.ownerId)!==job.ownerId||!Number.isSafeInteger(job.version)||job.version<0||job.version>=Number.MAX_SAFE_INTEGER||event.expectedVersion!==job.version)throw new Error('STALE_OR_FOREIGN_JOB');
  if(!ALLOWED.has(job.tool))throw new Error('TOOL_NOT_ALLOWED');
  // Reject states unreachable under the SQL transition graph before deriving a receipt.
  const versions={awaiting_approval:[0],queued:[1],running:[2],cancelled:[1,2],completed:[3],needs_review:[3]};
  if(typeof job.status!=='string'||!Object.hasOwn(versions,job.status)||!versions[job.status].includes(job.version)
    ||typeof job.requestId!=='string'||!UUID.test(job.requestId)||job.requestId!==job.requestId.toLowerCase()
    ||!Number.isSafeInteger(job.notBefore)||job.notBefore<0
    ||(job.status==='running'?(typeof job.leaseId!=='string'||!UUID.test(job.leaseId)||job.leaseId!==job.leaseId.toLowerCase()||!Number.isSafeInteger(job.leaseUntil)||job.leaseUntil<=job.notBefore):(job.leaseId!==null||job.leaseUntil!==null)))throw new Error('INVALID_QUEUE_STATE');
  const next=(status,extra={})=>({...job,status,version:job.version+1,...extra});
  if(event.type==='approve'&&job.status==='awaiting_approval')return next('queued');
  if(event.type==='cancel'&&['awaiting_approval','queued'].includes(job.status))return next('cancelled');
  if(event.type==='cancel'&&job.status==='running')return next('needs_review',{leaseId:null,leaseUntil:null});
  if(event.type==='claim'&&job.status==='queued'){
    if(now<time(job.notBefore))throw new Error('NOT_DUE');
    const leaseId=requireUuid(event.leaseId),leaseUntil=time(event.leaseUntil);
    if(leaseUntil<=now||leaseUntil-now>MAX_LEASE)throw new Error('INVALID_LEASE');
    return next('running',{leaseId,leaseUntil});
  }
  if(job.status==='running'){
    const expiry=time(job.leaseUntil);
    if(event.type==='expire'&&now>=expiry)return next('needs_review',{leaseId:null,leaseUntil:null});
    if(['complete','fail'].includes(event.type)){
      if(requireUuid(event.leaseId)!==job.leaseId||now>=expiry)throw new Error('LEASE_LOST');
      return next(event.type==='complete'?'completed':'needs_review',{leaseId:null,leaseUntil:null});
    }
  }
  throw new Error('INVALID_TRANSITION');
}
