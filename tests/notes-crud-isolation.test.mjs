import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyNotesIsolation } from '../scripts/notes-crud-isolation-core.mjs';

function fixture(mode='good') {
  const a={userId:'00000000-0000-4000-8000-000000000001'},b={userId:'00000000-0000-4000-8000-000000000002'};
  const ids=Array.from({length:4},(_,i)=>'00000000-0000-4000-8000-00000000000'+(i+3));
  const records=new Map(),calls=[];
  const ok=rows=>({status:200,rows}),no=()=>({status:403,code:'42501'});
  const request=async ({actor,method,id,body,owner})=>{
    calls.push({actor,method,id,owner});
    const row=records.get(id),owned=row?.user_id===actor.userId;
    if(method==='POST'){
      if(body.user_id!==actor.userId && mode!=='forged-insert')return no();
      records.set(id,{...body,version:1});return {status:201,rows:[records.get(id)]};
    }
    if(method==='GET')return ok(row&&(owned||mode==='read-leak')?[row]:[]);
    if(method==='DELETE' && owner && mode==='cleanup-failure')return {status:500};
    if(owner&&row?.user_id!==owner)return ok([]);
    if(method==='PATCH'){
      if(!owned){
        if(row&&mode==='silent-update')records.set(id,{...row,data:body.data,version:row.version+1});
        if(mode==='unauthenticated')return {status:401};
        return ok([]);
      }
      if(body.user_id&&body.user_id!==actor.userId&&mode!=='owner-reassignment')return no();
      records.set(id,{...row,...body,version:row.version+1});return ok([records.get(id)]);
    }
    if(method==='DELETE'){
      if(!owner&&!owned&&row&&mode==='silent-delete')records.delete(id);
      if(!owned)return ok([]);
      records.delete(id);return ok([row]);
    }
    throw new Error('Unexpected fixture request');
  };
  return {a,b,ids,request,records,calls};
}
test('two owners pass CRUD and cleanup using generated fixture IDs only', async () => {
  const f=fixture();
  assert.deepEqual(await verifyNotesIsolation(f),{scope:'notes-only',directions:2,production_release_approved:false});
  assert.equal(f.records.size,0);
  assert.ok(f.calls.every(call=>f.ids.includes(call.id)));
  for(const actor of [f.a,f.b]){
    const foreign=f.ids[actor===f.a?1:0];
    assert.ok(f.calls.some(call=>call.actor===actor&&call.method==='PATCH'&&call.id===foreign));
    assert.ok(f.calls.some(call=>call.actor===actor&&call.method==='DELETE'&&call.id===foreign&&!call.owner));
  }
});
for(const mode of ['read-leak','silent-update','silent-delete','forged-insert','owner-reassignment','unauthenticated','cleanup-failure']){
  test('fails closed: '+mode,async()=>{
    const f=fixture(mode);
    await assert.rejects(verifyNotesIsolation(f),/Notes isolation:/);
    assert.ok(f.calls.every(call=>f.ids.includes(call.id)));
  });
}
test('duplicate identities or fixture IDs fail before any transport call',async()=>{
  for(const type of ['identity','id']){
    const f=fixture();if(type==='identity')f.b=f.a;else f.ids[1]=f.ids[0];
    await assert.rejects(verifyNotesIsolation(f),/Notes isolation:/);
    assert.equal(f.calls.length,0);
  }
});
