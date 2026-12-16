// Bounded scheduler tick for an explicitly authenticated owner.
// Dependency-injected only: no timers, external dispatch, or implicit approval.
// Host must supply an owner-scoped due-job reader and durable worker dependencies.
import { runQueuedJob } from './eyra-queue-worker.mjs';

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const allowed=new Set(['project.list','tasks.list','calendar.list_events','library.list_papers']);
const fields=['ownerId','requestId','tool','notBefore','status','version','leaseId','leaseUntil'];
const validClock=value=>Number.isSafeInteger(value)&&value>=0&&value<=Number.MAX_SAFE_INTEGER-60000;
function own(value,key){const d=Object.getOwnPropertyDescriptor(value,key);return Boolean(d?.enumerable&&Object.hasOwn(d,'value'));}
function normalizeBatch(rows,owner,at,limit){
  if(!Array.isArray(rows)||rows.length>limit||Reflect.ownKeys(rows).length!==rows.length+1)throw Error('INVALID_DUE_BATCH');
  const seen=new Set(), jobs=[];
  for(let i=0;i<rows.length;i++){
    if(!own(rows,String(i)))throw Error('INVALID_DUE_BATCH');
    const row=rows[i];
    if(!row||![Object.prototype,null].includes(Object.getPrototypeOf(row))||!fields.every(key=>own(row,key)))throw Error('INVALID_DUE_BATCH');
    const job=Object.fromEntries(fields.map(key=>[key,row[key]]));
    if(job.ownerId!==owner||typeof job.requestId!=='string'||!UUID.test(job.requestId)||job.requestId!==job.requestId.toLowerCase()||seen.has(job.requestId)||!allowed.has(job.tool)||job.status!=='queued'||!validClock(job.notBefore)||job.notBefore>at||!Number.isSafeInteger(job.version)||job.version<1||job.version>=Number.MAX_SAFE_INTEGER-1||job.leaseId!==null||job.leaseUntil!==null)throw Error('INVALID_DUE_BATCH');
    seen.add(job.requestId);jobs.push(job);
  }
  return jobs.sort((a,b)=>a.notBefore-b.notBefore||a.requestId.localeCompare(b.requestId));
}

/** One explicitly invoked owner-scoped cycle with a bounded dispatch budget.
 * Host dependencies must enforce their own I/O timeouts; receipt settlement can
 * finish after the dispatch budget. No auto-retry or recurring schedule.
 * @param {string} ownerId
 * @param {{now:Function,listDue:Function,worker:object}} deps
 * @param {{limit?:number,budgetMs?:number}} options
 */
export async function runOwnerQueueTick(ownerId,deps,{limit=5,budgetMs=30000}={}){
  if(typeof ownerId!=='string'||!UUID.test(ownerId)||ownerId!==ownerId.toLowerCase()||!Number.isInteger(limit)||limit<1||limit>8||!Number.isInteger(budgetMs)||budgetMs<1||budgetMs>30000)throw Error('INVALID_TICK');
  // Share the latest observed clock across all workers in this tick. A rollback
  // or unreadable clock permanently invalidates this invocation.
  let previous=-1,clockFailed=false;
  const now=()=>{
    if(clockFailed)throw Error('INVALID_CLOCK');
    try{
      const at=deps.now();
      if(!validClock(at)||at<previous)throw Error('INVALID_CLOCK');
      previous=at;
      return at;
    }catch{clockFailed=true;throw Error('INVALID_CLOCK');}
  };
  const started=now();
  const dispatchDeadline=started+budgetMs;
  const jobs=normalizeBatch(await deps.listDue(ownerId,started,limit),ownerId,started,limit);
  const receipts=[];
  for(const job of jobs){
    let at;
    try{at=now();}
    catch{return {status:'clock_unconfirmed',receipts,remaining:jobs.length-receipts.length};}
    if(at-started>=budgetMs)return {status:'budget_reached',receipts,remaining:jobs.length-receipts.length};
    // The existing worker must perform fresh authorization, CAS claim and
    // durable result recording. Never assume a due row is permission.
    let result;
    try{result=await runQueuedJob(job,{...deps.worker,now},{dispatchDeadline});}
    catch{return {status:'needs_review',receipts,remaining:jobs.length-receipts.length};}
    if(result.status==='budget_reached')return {status:'budget_reached',receipts,remaining:jobs.length-receipts.length};
    receipts.push({requestId:job.requestId,status:result.status});
    if(!['completed','not_authorized','not_due'].includes(result.status))return {status:'needs_review',receipts,remaining:jobs.length-receipts.length};
  }
  return {status:'tick_finished',receipts,remaining:0};
}
