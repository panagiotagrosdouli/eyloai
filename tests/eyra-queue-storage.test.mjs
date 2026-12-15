import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { insertQueueIntent, readQueueIntent, persistQueueTransition } from '../server/eyra-queue-storage.mjs';
const owner='00000000-0000-4000-8000-000000000001', foreign='00000000-0000-4000-8000-000000000002';
const requestId='10000000-0000-4000-8000-000000000001';
const identity={user:{id:owner},serverKey:'sb_secret_fixture',supabaseUrl:'https://queue-test.supabase.co'};
const now=1000000, input={requestId,tool:'tasks.list',notBefore:now};
const initial={user_id:owner,request_id:requestId,tool:input.tool,not_before_ms:now,status:'awaiting_approval',version:0,lease_id:null,lease_until_ms:null};
const previous=process.env.EYRA_QUEUE_STORAGE_ENABLED;
const previousFetch=globalThis.fetch;
after(()=>{globalThis.fetch=previousFetch;if(previous===undefined)delete process.env.EYRA_QUEUE_STORAGE_ENABLED;else process.env.EYRA_QUEUE_STORAGE_ENABLED=previous;});
const reply=rows=>new Response(JSON.stringify(rows));
const enable=()=>{process.env.EYRA_QUEUE_STORAGE_ENABLED='true';};
test('storage is disabled by default and does not contact the database',async()=>{
  delete process.env.EYRA_QUEUE_STORAGE_ENABLED;
  globalThis.fetch=()=>{throw new Error('unexpected network');};
  await assert.rejects(()=>insertQueueIntent(identity,input,now),/QUEUE_STORAGE_DISABLED/);
});
test('insert binds owner and returns exact receipt',async()=>{
  enable();
  globalThis.fetch=async(url,options)=>{
    assert.equal(new URL(url).searchParams.get('on_conflict'),'user_id,request_id');
    assert.equal(options.headers.apikey,identity.serverKey);
    assert.deepEqual(JSON.parse(options.body),initial);
    return reply([initial]);
  };
  assert.equal((await insertQueueIntent(identity,input,now)).status,'awaiting_approval');
});
test('duplicate, malformed or mismatched insert receipts never report success',async()=>{
  enable();
  for(const rows of [[],[initial,initial],[{...initial,user_id:foreign}],[{...initial,status:'queued'}],[{...initial,lease_id:'bad'}]]){
    globalThis.fetch=async()=>reply(rows);
    await assert.rejects(()=>insertQueueIntent(identity,input,now),/QUEUE_(WRITE_UNCONFIRMED|INVALID_RECEIPT)/);
  }
});
test('read is owner scoped and rejects foreign and duplicate records',async()=>{
  enable();
  for(const rows of [[{...initial,user_id:foreign}],[initial,initial]]){
    globalThis.fetch=async(url)=>{
      assert.equal(new URL(url).searchParams.get('user_id'),'eq.'+owner);
      return reply(rows);
    };
    await assert.rejects(()=>readQueueIntent(identity,requestId),/QUEUE_INVALID_RECEIPT/);
  }
});
test('conditional transition checks owner, status, version and exact persisted fields',async()=>{
  enable();
  globalThis.fetch=async(url,options)=>{
    const params=new URL(url).searchParams;
    assert.equal(params.get('user_id'),'eq.'+owner);
    assert.equal(params.get('request_id'),'eq.'+requestId);
    if(options.method==='GET')return reply([initial]);
    assert.equal(options.method,'PATCH');
    assert.equal(params.get('version'),'eq.0');
    assert.equal(params.get('status'),'eq.awaiting_approval');
    const changed=JSON.parse(options.body);
    assert.deepEqual(changed,{status:'queued',version:1,lease_id:null,lease_until_ms:null});
    return reply([{...initial,...changed}]);
  };
  assert.equal((await persistQueueTransition(identity,requestId,{ownerId:owner,expectedVersion:0,type:'approve'},now)).version,1);
});
test('competing transition or ambiguous response is not retried',async()=>{
  enable();
  for(const rows of [[],[{...initial,status:'queued',version:2}]]){
    let patches=0;
    globalThis.fetch=async(url,options)=>{
      if(options.method==='GET')return reply([initial]);
      patches++;
      return reply(rows);
    };
    await assert.rejects(()=>persistQueueTransition(identity,requestId,{ownerId:owner,expectedVersion:0,type:'approve'},now),/QUEUE_WRITE_UNCONFIRMED/);
    assert.equal(patches,1);
  }
});
test('foreign event rejected before network; stale version rejected before mutation',async()=>{
  enable();
  let reads=0;
  globalThis.fetch=async(url,options)=>{assert.equal(options.method,'GET');reads++;return reply([initial]);};
  await assert.rejects(()=>persistQueueTransition(identity,requestId,{ownerId:foreign,expectedVersion:0,type:'approve'},now),/QUEUE_IDENTITY_REQUIRED/);
  assert.equal(reads,0);
  await assert.rejects(()=>persistQueueTransition(identity,requestId,{ownerId:owner,expectedVersion:1,type:'approve'},now),/STALE_OR_FOREIGN_JOB/);
  assert.equal(reads,1);
});
