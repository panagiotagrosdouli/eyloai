import test from 'node:test';
import assert from 'node:assert/strict';
import { createEyraHistoryForOwner } from '../src/lib/eyra-history-owner.mjs';
const owner='30000000-0000-4000-8000-000000000001';
const other='30000000-0000-4000-8000-000000000002';
const id='abcdefab-0000-4000-8000-abcdefabcdef';
const row={id,user_id:owner,title:'Research',version:1,updated_date:'2026-12-14T10:00:00Z'};
const message={user_id:owner,conversation_id:id,sequence_number:1};
function fixture(results){
  const calls=[];
  const api=createEyraHistoryForOwner({ownerId:owner,config:{ok:true,values:{VITE_SUPABASE_URL:'https://fixture.supabase.co',VITE_SUPABASE_ANON_KEY:'fixture'}},request:async(url,init,expectedOwner)=>{assert.equal(expectedOwner,owner);const parsed=new URL(url);assert.equal(parsed.searchParams.get('user_id'),'eq.'+owner);calls.push({parsed,init});return Response.json(results.shift());},readJson:r=>r.json(),restoreMessages:rows=>rows});
  return {api,calls};
}
test('uppercase conversation UUID loads canonical Postgres receipt',async()=>{const f=fixture([[row],[message]]);assert.deepEqual((await f.api.load(id.toUpperCase())).messages,[message]);assert.equal(f.calls[0].parsed.searchParams.get('id'),'eq.'+id);assert.equal(f.calls[1].parsed.searchParams.get('conversation_id'),'eq.'+id);});
test('uppercase conversation UUID rename confirms canonical receipt',async()=>{const f=fixture([[{...row,title:'New',version:2}]]);assert.equal((await f.api.rename(id.toUpperCase(),1,'New')).version,2);assert.equal(f.calls[0].parsed.searchParams.get('id'),'eq.'+id);});
test('uppercase conversation UUID delete confirms canonical receipt',async()=>{const f=fixture([[row]]);await f.api.remove(id.toUpperCase(),1);assert.equal(f.calls[0].parsed.searchParams.get('id'),'eq.'+id);});
test('case-variant duplicate conversation IDs fail closed',async()=>{await assert.rejects(fixture([[row,{...row,id:id.toUpperCase()}]]).api.list(),/could not be verified/);});
test('foreign owner and wrong version remain rejected',async()=>{await assert.rejects(fixture([[{...row,user_id:other}]]).api.load(id.toUpperCase()),/could not be verified/);await assert.rejects(fixture([[{...row,title:'New',version:3}]]).api.rename(id.toUpperCase(),1,'New'),/could not be verified/);await assert.rejects(fixture([[{...row,version:2}]]).api.remove(id.toUpperCase(),1),/could not be verified/);});
test('invalid IDs never dispatch requests',async()=>{const f=fixture([]);for(const invalid of [null,[id],' '+id,'not-an-id']){await assert.rejects(f.api.load(invalid));await assert.rejects(f.api.rename(invalid,1,'New'));await assert.rejects(f.api.remove(invalid,1));}assert.equal(f.calls.length,0);});
