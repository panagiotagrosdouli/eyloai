import test from 'node:test';
import assert from 'node:assert/strict';
import { listExpiredQueueIntents } from '../server/eyra-queue-storage.mjs';
import { recoverStoredOwnerQueueJobs } from '../server/eyra-queue-recovery.mjs';

const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const other='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const id=n=>'bbbbbbbb-bbbb-4bbb-8bbb-'+String(n).padStart(12,'0');
const now=1000;
const row=n=>({user_id:owner,request_id:id(n),tool:'library.list_papers',not_before_ms:100,status:'running',version:2,lease_id:id(n+10),lease_until_ms:now});
function fixture(t){
  const before=globalThis.fetch, flag=process.env.EYRA_QUEUE_STORAGE_ENABLED;
  process.env.EYRA_QUEUE_STORAGE_ENABLED='true';
  t.after(()=>{globalThis.fetch=before;if(flag===undefined)delete process.env.EYRA_QUEUE_STORAGE_ENABLED;else process.env.EYRA_QUEUE_STORAGE_ENABLED=flag;});
  const identity={user:{id:owner},serverKey:'sb_secret_fixture',supabaseUrl:'https://fixture.invalid'};
  const rows=new Map([1,2].map(n=>[id(n),row(n)]));
  const calls=[];
  let lose=false;
  globalThis.fetch=async(url,options)=>{
    const u=new URL(url),q=u.searchParams;
    assert.equal(u.origin,'https://fixture.invalid');
    assert.equal(q.get('user_id'),'eq.'+owner);
    assert.equal(options.headers.apikey,'sb_secret_fixture');
    calls.push(options.method);
    const request=q.get('request_id');
    if(options.method==='GET'){
      if(request){const saved=rows.get(request.slice(3));return Response.json(saved?[saved]:[]);}
      assert.equal(q.get('status'),'eq.running');assert.equal(q.get('lease_until_ms'),'lte.'+now);
      assert.equal(q.get('order'),'lease_until_ms.asc,request_id.asc');
      return Response.json([...rows.values()].reverse().slice(0,Number(q.get('limit'))));
    }
    assert.equal(options.method,'PATCH');
    const saved=rows.get(request.slice(3));
    if(!saved||!['version','status','tool','not_before_ms','lease_id','lease_until_ms'].every(k=>q.get(k)===(saved[k]===null?'is.null':'eq.'+saved[k])))return Response.json([]);
    const patch=JSON.parse(options.body);
    assert.deepEqual(patch,{status:'needs_review',version:saved.version+1,lease_id:null,lease_until_ms:null});
    const next={...saved,...patch};rows.set(saved.request_id,next);
    if(lose)throw Error('simulated lost recovery receipt');
    return Response.json([next]);
  };
  return {identity,rows,calls,lose:()=>{lose=true;},deps:{now:()=>now,authorize:async()=>true}};
}
test('expired owner leases recover deterministically to review, never queued or dispatched',async t=>{
  const f=fixture(t);
  const result=await recoverStoredOwnerQueueJobs(f.identity,f.deps);
  assert.deepEqual(result,{status:'recovery_finished',receipts:[1,2].map(n=>({requestId:id(n),status:'needs_review'})),remaining:0});
  assert.ok([...f.rows.values()].every(r=>r.status==='needs_review'&&r.version===3&&r.lease_id===null));
});
test('foreign, future, duplicate or wrong-state lease invalidates the entire batch before writes',async t=>{
  const f=fixture(t);
  for(const invalid of [{...row(2),user_id:other},{...row(2),lease_until_ms:now+1},row(1),{...row(2),status:'queued',lease_id:null,lease_until_ms:null},{...row(2),version:1}]){
    f.rows.set(id(2),invalid);
    await assert.rejects(recoverStoredOwnerQueueJobs(f.identity,f.deps),/QUEUE_INVALID_RECEIPT/);
  }
  assert.ok(f.calls.every(m=>m==='GET'));
});
test('fresh authorization denial and stale lease prevent writes',async t=>{
  const f=fixture(t);
  f.deps.authorize=async job=>{
    if(job.requestId===id(1))return false;
    f.rows.set(id(2),{...row(2),lease_id:id(99)});
    return true;
  };
  const result=await recoverStoredOwnerQueueJobs(f.identity,f.deps);
  assert.deepEqual(result,{status:'recovery_unconfirmed',receipts:[{requestId:id(1),status:'not_authorized'}],remaining:1});
  assert.ok(f.calls.every(m=>m==='GET'));
});
test('lost receipt stops subsequent writes and captures owner before awaiting grants',async t=>{
  const f=fixture(t);f.lose();
  f.deps.authorize=async()=>{f.identity.user.id=other;f.identity.serverKey='changed';return true;};
  const result=await recoverStoredOwnerQueueJobs(f.identity,f.deps);
  assert.equal(result.status,'recovery_unconfirmed');assert.equal(result.remaining,2);
  assert.equal(f.rows.get(id(1)).status,'needs_review');assert.equal(f.rows.get(id(2)).status,'running');
  assert.equal(f.calls.filter(m=>m==='PATCH').length,1);
});
test('disabled storage, invalid input, or exhausted authorization budget never writes',async t=>{
  const f=fixture(t);
  await assert.rejects(listExpiredQueueIntents(f.identity,now,9),/QUEUE_INVALID_EXPIRY_QUERY/);
  delete process.env.EYRA_QUEUE_STORAGE_ENABLED;
  await assert.rejects(recoverStoredOwnerQueueJobs(f.identity,f.deps),/QUEUE_STORAGE_DISABLED/);
  assert.equal(f.calls.length,0);
  process.env.EYRA_QUEUE_STORAGE_ENABLED='true';
  let at=now;
  f.deps.now=()=>at;f.deps.authorize=async()=>{at+=30000;return true;};
  assert.equal((await recoverStoredOwnerQueueJobs(f.identity,f.deps)).status,'budget_reached');
  assert.ok(f.calls.every(m=>m==='GET'));
});
