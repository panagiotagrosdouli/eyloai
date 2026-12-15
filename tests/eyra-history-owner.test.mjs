import test from 'node:test';
import assert from 'node:assert/strict';
import { createEyraHistoryForOwner } from '../src/lib/eyra-history-owner.mjs';

const owner = '30000000-0000-4000-8000-000000000001';
const other = '30000000-0000-4000-8000-000000000002';
const id = '30000000-0000-4000-8000-000000000003';
const row = { id, user_id: owner, title: 'Research', version: 1, updated_date: '2026-12-14T10:00:00Z' };
const msg = sequence_number => ({ user_id: owner, conversation_id: id, sequence_number, role: 'user', content: {text:'Question'}, sources: [], created_date: row.updated_date });
function fixture(results, overrides = {}) {
  const calls = [];
  const api = createEyraHistoryForOwner({
    ownerId: owner, config: {ok:true,values:{VITE_SUPABASE_URL:'https://fixture.supabase.co/',VITE_SUPABASE_ANON_KEY:'public-fixture'}},
    request: async (url, init, expectedOwner) => {
      assert.equal(expectedOwner, owner);
      const parsed = new URL(url);
      assert.equal(parsed.origin, 'https://fixture.supabase.co');
      assert.equal(parsed.searchParams.get('user_id'), 'eq.' + owner);
      assert.equal(init.redirect, 'error');
      assert.equal(init.cache, 'no-store');
      calls.push({url:parsed,init});
      const next = results.shift();
      if (next instanceof Error) throw next;
      return next instanceof Response ? next : Response.json(next);
    }, readJson: response => response.json(), restoreMessages: rows => rows.map(r=>r.sequence_number), ...overrides,
  });
  return {api,calls};
}

test('list uses owner-bound request and rejects duplicate or foreign records', async()=>{
  const f=fixture([[row]]);
  assert.deepEqual(await f.api.list(),[{id,title:'Research',version:1,updated_date:row.updated_date}]);
  assert.equal(f.calls[0].url.searchParams.get('limit'),'20');
  for(const rows of [[row,row],[{...row,user_id:other}],[{...row,version:'1'}],{},null]) await assert.rejects(fixture([rows]).api.list(),/could not be verified/);
});
test('restore checks exact thread, owner and descending message sequence before chronological normalization',async()=>{
  const f=fixture([[row],[msg(3),msg(2)]]);
  assert.deepEqual((await f.api.load(id)).messages,[2,3]);
  assert.equal(f.calls[1].url.pathname,'/rest/v1/eyra_messages');
  assert.equal(f.calls[1].url.searchParams.get('conversation_id'),'eq.'+id);
  assert.equal(f.calls[1].url.searchParams.get('order'),'sequence_number.desc');
  assert.equal(f.calls[1].url.searchParams.get('limit'),'30');
  for(const messages of [[{...msg(1),user_id:other}],[{...msg(1),conversation_id:other}],[msg(1),msg(1)],[msg(1),msg(2)],Array.from({length:31},(_,i)=>msg(31-i))]) await assert.rejects(fixture([[row],messages]).api.load(id),/could not be verified/);
  const wrong=fixture([[{...row,id:other}]]);
  await assert.rejects(wrong.api.load(id));assert.equal(wrong.calls.length,1);
});
test('rename requires exact optimistic version and verified owner receipt',async()=>{
  const f=fixture([[{...row,title:'New',version:2}]]);
  assert.equal((await f.api.rename(id,1,'New')).version,2);
  assert.equal(f.calls[0].init.method,'PATCH');
  assert.equal(f.calls[0].init.headers.prefer,'return=representation');
  assert.equal(f.calls[0].url.searchParams.get('version'),'eq.1');
  assert.deepEqual(JSON.parse(f.calls[0].init.body),{title:'New'});
  for(const rows of [[],[{...row,title:'New',version:2,user_id:other}],[{...row,title:'New',version:3}]]) await assert.rejects(fixture([rows]).api.rename(id,1,'New'));
});
test('delete requires the exact removed owner, ID and version',async()=>{
  const f=fixture([[row]]);
  await f.api.remove(id,1);
  assert.equal(f.calls[0].init.method,'DELETE');
  assert.equal(f.calls[0].url.searchParams.get('version'),'eq.1');
  for(const rows of [[],[{...row,user_id:other}],[{...row,id:other}],[{...row,version:2}]]) await assert.rejects(fixture([rows]).api.remove(id,1));
});
test('invalid IDs and mutation versions cannot dispatch',async()=>{
  const f=fixture([]);
  await assert.rejects(f.api.load('invalid'));
  await assert.rejects(f.api.rename(id,undefined,'New'));
  await assert.rejects(f.api.remove(id,0));
  assert.equal(f.calls.length,0);
  assert.throws(()=>fixture([],{ownerId:null}),/Sign in/);
});
test('account switch, cancellation and missing schema cannot confirm private data',async()=>{
  await assert.rejects(fixture([Object.assign(new Error('private data'),{code:'SESSION_CHANGED'})]).api.list(),/Your account changed/);
  await assert.rejects(fixture([Response.json({code:'42P01',message:'private data'},{status:404})]).api.list(),{code:'EYRA_CLOUD_HISTORY_UNAVAILABLE'});
  const controller=new AbortController();controller.abort();
  const f=fixture([],{signal:controller.signal});
  await assert.rejects(f.api.list(),{name:'AbortError'});assert.equal(f.calls.length,0);
  const later=new AbortController();
  await assert.rejects(fixture([[row]],{signal:later.signal,readJson:async response=>{later.abort();return response.json();}}).api.list(),{name:'AbortError'});
});
