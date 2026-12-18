// Explicit, server-side composition of the proposed queue storage and scheduler.
// No API, timer, live authorization grant provider or result recorder is registered.
// The caller must be trusted, already authenticated, and provide fresh revocable
// authorizations plus bounded read-only execution with a durable result receipt.
import { randomUUID } from 'node:crypto';
import { UUID } from './eyra-run-ledger.mjs';
import { listDueQueueIntents, readQueueIntent, persistQueueTransition } from './eyra-queue-storage.mjs';
import { runOwnerQueueTick } from './eyra-queue-tick.mjs';

/**
 * @param {{user:{id:string},serverKey:string,supabaseUrl:string}} identity
 * @param {{now:()=>number,authorize:Function,executeAndRecord:Function}} deps
 * @param {{limit?:number,budgetMs?:number}} options
 */
export async function runStoredOwnerQueueTick(identity,deps,options={}){
  if(typeof identity?.user?.id!=='string'||!UUID.test(identity.user.id)||typeof identity.serverKey!=='string'||!identity.serverKey||typeof identity.supabaseUrl!=='string'||!identity.supabaseUrl)throw Error('QUEUE_IDENTITY_REQUIRED');
  if(typeof deps?.now!=='function'||typeof deps.authorize!=='function'||typeof deps.executeAndRecord!=='function')throw Error('QUEUE_HOST_REQUIRED');
  const owner=identity.user.id.toLowerCase();
  // Bind the original verified identity for the entire asynchronous cycle.
  const scoped=Object.freeze({user:Object.freeze({id:owner}),serverKey:identity.serverKey,supabaseUrl:identity.supabaseUrl});
  const now=deps.now, authorize=deps.authorize, executeAndRecord=deps.executeAndRecord;
  const requireOwner=job=>{if(job?.ownerId!==owner)throw Error('QUEUE_IDENTITY_REQUIRED');};
  return runOwnerQueueTick(owner,{
    now,
    listDue:(id,at,limit)=>{
      if(id!==owner)throw Error('QUEUE_IDENTITY_REQUIRED');
      return listDueQueueIntents(scoped,at,limit);
    },
    worker:{
      newLeaseId:randomUUID,
      authorize:(job,phase)=>{requireOwner(job);return authorize({...job},phase);},
      read:(id,requestId)=>{
        if(id!==owner)throw Error('QUEUE_IDENTITY_REQUIRED');
        return readQueueIntent(scoped,requestId);
      },
      persist:(job,event,at)=>{
        requireOwner(job);requireOwner(event);
        return persistQueueTransition(scoped,job.requestId,event,at,job);
      },
      executeAndRecord:(job,deadline)=>{requireOwner(job);return executeAndRecord({...job},deadline);},
    }
  },options);
}
