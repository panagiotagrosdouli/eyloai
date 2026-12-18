// Explicit owner-scoped expired-lease recovery. No dispatch, automatic replay,
// timer, route, or production feature activation. The caller must authenticate
// the owner and provide fresh authorization for each recovery write.
import { UUID } from './eyra-run-ledger.mjs';
import { listExpiredQueueIntents, persistQueueTransition } from './eyra-queue-storage.mjs';

const validTime = value => Number.isSafeInteger(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER - 60000;

/**
 * @param {{user:{id:string},serverKey:string,supabaseUrl:string}} identity
 * @param {{now:()=>number,authorize:Function}} deps
 * @param {{limit?:number,budgetMs?:number}} options
 */
export async function recoverStoredOwnerQueueJobs(identity, deps, {limit=5,budgetMs=30000}={}) {
  if(typeof identity?.user?.id!=='string'||!UUID.test(identity.user.id)||typeof identity.serverKey!=='string'||!identity.serverKey||typeof identity.supabaseUrl!=='string'||!identity.supabaseUrl) throw Error('QUEUE_IDENTITY_REQUIRED');
  if(typeof deps?.now!=='function'||typeof deps.authorize!=='function') throw Error('QUEUE_HOST_REQUIRED');
  if(!Number.isInteger(limit)||limit<1||limit>8||!Number.isInteger(budgetMs)||budgetMs<1||budgetMs>30000) throw Error('INVALID_RECOVERY');
  const owner=identity.user.id.toLowerCase();
  const scoped=Object.freeze({user:Object.freeze({id:owner}),serverKey:identity.serverKey,supabaseUrl:identity.supabaseUrl});
  const now=deps.now, authorize=deps.authorize;
  const started=now();
  if(!validTime(started)) throw Error('INVALID_CLOCK');
  const jobs=await listExpiredQueueIntents(scoped,started,limit);
  const receipts=[];
  let previous=started;
  const stop=status=>({status,receipts,remaining:jobs.length-receipts.length});
  for(const job of jobs) {
    let at;
    try{at=now();}catch{return stop('clock_unconfirmed');}
    if(!validTime(at)||at<previous) return stop('clock_unconfirmed');
    if(at-started>=budgetMs) return stop('budget_reached');
    previous=at;
    let allowed;
    try{allowed=await authorize({...job},'expire');}catch{return stop('authorization_unconfirmed');}
    if(allowed!==true){receipts.push({requestId:job.requestId,status:'not_authorized'});continue;}
    try{at=now();}catch{return stop('clock_unconfirmed');}
    if(!validTime(at)||at<previous) return stop('clock_unconfirmed');
    if(at-started>=budgetMs) return stop('budget_reached');
    previous=at;
    try{
      const saved=await persistQueueTransition(scoped,job.requestId,{type:'expire',ownerId:owner,expectedVersion:job.version},at,job);
      if(saved.status!=='needs_review'||saved.version!==job.version+1||saved.leaseId!==null||saved.leaseUntil!==null) return stop('recovery_unconfirmed');
      receipts.push({requestId:job.requestId,status:'needs_review'});
    }catch{return stop('recovery_unconfirmed');}
  }
  return stop('recovery_finished');
}
