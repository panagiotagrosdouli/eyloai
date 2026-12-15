import test from 'node:test';
import assert from 'node:assert/strict';
import {runStoredOwnerQueueTick} from '../server/eyra-queue-runtime.mjs';
const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const other='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const id=n=>'bbbbbbbb-bbbb-4bbb-8bbb-'+String(n).padStart(12,'0');
const now=1000;
const row=n=>({user_id:owner,request_id:id(n),tool:'library.list_papers',not_before_ms:now,status:'queued',version:1,lease_id:null,lease_until_ms:null});
function fixture(t){
 const previous=globalThis.fetch, flag=process.env.EYRA_QUEUE_STORAGE_ENABLED;
 process.env.EYRA_QUEUE_STORAGE_ENABLED='true';
 t.after(()=>{globalThis.fetch=previous;if(flag===undefined)delete process.env.EYRA_QUEUE_STORAGE_ENABLED;else process.env.EYRA_QUEUE_STORAGE_ENABLED=flag;});
 const identity={user:{id:owner},serverKey:'sb_secret_fixture',supabaseUrl:'https://fixture.invalid'};
 const rows=new Map([1,2].map(n=>[id(n),row(n)]));
 const calls=[], executions=[];
 let lost=false;
 globalThis.fetch=async(url,options)=>{
  const u=new URL(url),q=u.searchParams;
  assert.equal(u.origin,'https://fixture.invalid');
  assert.equal(u.pathname,'/rest/v1/eyra_queue_jobs');
  assert.equal(q.get('user_id'),'eq.'+owner);
  assert.equal(options.headers.apikey,'sb_secret_fixture');
  calls.push(options.method);
  if(options.method==='GET'){
   const request=q.get('request_id');
   if(request){const saved=rows.get(request.slice(3));return Response.json(saved?[saved]:[]);}
   assert.equal(q.get('status'),'eq.queued');assert.equal(q.get('not_before_ms'),'lte.'+now);
   return Response.json([...rows.values()].filter(r=>r.status==='queued').slice(0,Number(q.get('limit'))));
  }
  assert.equal(options.method,'PATCH');
  const saved=rows.get(q.get('request_id').slice(3));
  if(!saved||!['version','status','tool','not_before_ms','lease_id','lease_until_ms'].every(k=>q.get(k)===(saved[k]===null?'is.null':'eq.'+saved[k])))return Response.json([]);
  const next={...saved,...JSON.parse(options.body)};rows.set(saved.request_id,next);
  if(lost&&next.status==='running')throw Error('simulated lost claim receipt');
  return Response.json([next]);
 };
 const deps={now:()=>now,authorize:async()=>true,executeAndRecord:async(job,{deadline})=>{
  assert.equal(job.ownerId,owner);assert.equal(job.tool,'library.list_papers');assert.equal(deadline,Math.min(job.leaseUntil,now+30000));
  executions.push(job.requestId);
  return {ownerId:owner,requestId:job.requestId,version:job.version,leaseId:job.leaseId,recorded:true};
 }};
 return {identity,rows,deps,calls,executions,lose:()=>{lost=true;}};
}
test('stored tick composes real queue adapters and worker with owner-bound CAS receipts',async t=>{
 const f=fixture(t);
 const result=await runStoredOwnerQueueTick(f.identity,f.deps);
 assert.equal(result.status,'tick_finished');
 assert.deepEqual(f.executions,[id(1),id(2)]);
 assert.ok([...f.rows.values()].every(r=>r.status==='completed'&&r.version===3&&r.lease_id===null));
});
test('revoked permission or same-version snapshot replacement never dispatches that job',async t=>{
 const f=fixture(t);
 f.deps.authorize=async(job,phase)=>{
  if(job.requestId===id(1))return false;
  if(phase==='claim')f.rows.set(id(2),{...f.rows.get(id(2)),tool:'tasks.list'});
  return true;
 };
 const result=await runStoredOwnerQueueTick(f.identity,f.deps);
 assert.equal(result.status,'needs_review');
 assert.deepEqual(result.receipts.map(r=>r.status),['not_authorized','claim_unconfirmed']);
 assert.equal(f.executions.length,0);
 assert.equal(f.calls.filter(c=>c==='PATCH').length,0);
});
test('lost claim receipt halts subsequent work; captured credentials stay owner scoped',async t=>{
 const f=fixture(t);f.lose();
 f.deps.authorize=async()=>{f.identity.user.id=other;f.identity.serverKey='changed';return true;};
 const result=await runStoredOwnerQueueTick(f.identity,f.deps);
 assert.equal(result.status,'needs_review');
 assert.equal(result.remaining,1);
 assert.equal(f.rows.get(id(1)).status,'running');
 assert.equal(f.rows.get(id(2)).status,'queued');
 assert.equal(f.executions.length,0);
});
test('disabled storage or missing host cannot dispatch any work',async t=>{
 const f=fixture(t);
 await assert.rejects(runStoredOwnerQueueTick(f.identity,{now:()=>now}),/QUEUE_HOST_REQUIRED/);
 delete process.env.EYRA_QUEUE_STORAGE_ENABLED;
 await assert.rejects(runStoredOwnerQueueTick(f.identity,f.deps),/QUEUE_STORAGE_DISABLED/);
 assert.equal(f.calls.length,0);
});
