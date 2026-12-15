import test from 'node:test';
import assert from 'node:assert/strict';
import { saveEyraSnapshotForOwner } from '../src/lib/eyra-snapshot-owner.mjs';

const snapshotId = '30000000-0000-4000-8000-000000000001';
const ownerId = 'owner-a';
const payload = {p_title:'Research',p_messages:[{role:'user',text:'Question',sources:[]}]};
const receipt = {id:snapshotId,user_id:ownerId,title:payload.p_title,version:1};
const config = {ok:true,values:{VITE_SUPABASE_URL:'https://fixture.supabase.co/',VITE_SUPABASE_ANON_KEY:'fixture-public-key'}};
const fixture = () => ({
  snapshotId, ownerId, payload, config,
  request: async (url, init, expected) => {
    assert.equal(url,'https://fixture.supabase.co/rest/v1/rpc/save_eyra_conversation_snapshot');
    assert.equal(expected,ownerId);
    assert.equal(init.method,'POST');
    assert.equal(init.redirect,'error');
    assert.equal(init.cache,'no-store');
    assert.equal(init.headers.apikey,'fixture-public-key');
    assert.deepEqual(JSON.parse(init.body),{...payload,p_snapshot_id:snapshotId});
    return Response.json(receipt);
  },
  readJson: response => response.json(),
});
test('snapshot save pins initiating owner and exact retry ID',async()=>{
  assert.deepEqual(await saveEyraSnapshotForOwner(fixture()),receipt);
});
test('missing owner, invalid snapshot ID and invalid configuration never dispatch',async()=>{
  let called=0;
  const args={...fixture(),request:async()=>{called++;}};
  for(const override of [{ownerId:null},{snapshotId:'invalid'},{config:{ok:false}}]) {
    await assert.rejects(saveEyraSnapshotForOwner({...args,...override}));
  }
  assert.equal(called,0);
});
test('successful HTTP status cannot confirm another owner, ID, title or malformed version',async()=>{
  for(const override of [{user_id:'owner-b'},{user_id:undefined},{id:'other'},{title:'other'},{version:'1'},{version:0}]) {
    await assert.rejects(saveEyraSnapshotForOwner({...fixture(),request:async()=>Response.json({...receipt,...override})}),/did not match/);
  }
});
test('account changes and unconfirmed transport failures never reveal provider data',async()=>{
  await assert.rejects(saveEyraSnapshotForOwner({...fixture(),request:async()=>{throw Object.assign(new Error('private data'),{code:'SESSION_CHANGED'});}}),/Your account changed/);
  await assert.rejects(saveEyraSnapshotForOwner({...fixture(),request:async()=>{throw new Error('private data');}}),e=>/reuse the same snapshot ID/.test(e.message)&&!e.message.includes('private data'));
});
test('schema absence remains distinct from policy and upstream failure',async()=>{
  await assert.rejects(saveEyraSnapshotForOwner({...fixture(),request:async()=>Response.json({code:'PGRST202',message:'private data'},{status:404})}),{code:'EYRA_CLOUD_HISTORY_UNAVAILABLE'});
  await assert.rejects(saveEyraSnapshotForOwner({...fixture(),request:async()=>Response.json({code:'42501',message:'private data'},{status:403})}),/Save was not confirmed/);
});
test('abort before dispatch or while reading the receipt prevents confirmation',async()=>{
  const controller=new AbortController();controller.abort();
  let called=0;
  await assert.rejects(saveEyraSnapshotForOwner({...fixture(),signal:controller.signal,request:async()=>{called++;}}),{name:'AbortError'});
  assert.equal(called,0);
  const later=new AbortController();
  await assert.rejects(saveEyraSnapshotForOwner({...fixture(),signal:later.signal,readJson:async response=>{later.abort();return response.json();}}),/Save was not confirmed/);
});
