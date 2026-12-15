import test from 'node:test';
import assert from 'node:assert/strict';
import { createEyraMemoryForOwner } from '../src/lib/eyra-memory-owner.mjs';

const owner = '30000000-0000-4000-8000-000000000001';
const other = '30000000-0000-4000-8000-000000000002';
const id = '30000000-0000-4000-8000-000000000003';
const preference = { user_id: owner, long_term_memory_enabled: true };
const row = { id, user_id: owner, category: 'interest', content: 'Research', provenance: 'user_asserted', created_date: '2026-12-01T00:00:00Z', expires_at: '2027-03-01T00:00:00Z' };
function fixture(results, overrides = {}) {
  const calls = [];
  const api = createEyraMemoryForOwner({
    ownerId: owner, config: { ok: true, values: { VITE_SUPABASE_URL: 'https://fixture.supabase.co/', VITE_SUPABASE_ANON_KEY: 'public-fixture' } },
    request: async (url, init, expected) => {
      assert.equal(expected, owner);
      const parsed = new URL(url);
      assert.equal(parsed.origin, 'https://fixture.supabase.co');
      assert.equal(init.redirect, 'error');
      assert.equal(init.cache, 'no-store');
      calls.push({ url: parsed, init });
      const next = results.shift();
      if (next instanceof Error) throw next;
      return next instanceof Response ? next : Response.json(next);
    },
    readJson: response => response.json(), ...overrides,
  });
  return { api, calls };
}
test('read uses explicit owner filters and a bounded list, including disabled memory', async () => {
  const f = fixture([[], [row]]);
  assert.deepEqual(await f.api.read(), { enabled: false, rows: [row] });
  for (const call of f.calls) assert.equal(call.url.searchParams.get('user_id'), 'eq.' + owner);
  assert.equal(f.calls[1].url.searchParams.get('limit'), '50');
  for (const saved of [[row,row], [{...row,user_id:other}], null]) await assert.rejects(fixture([[preference],saved]).api.read());
  await assert.rejects(fixture([[preference, preference]]).api.read());
  await assert.rejects(fixture([[null]]).api.read());
});
test('consent requires verified matching owner and boolean', async () => {
  const f = fixture([preference]);
  assert.deepEqual(await f.api.consent(true), preference);
  assert.equal(f.calls[0].url.pathname, '/rest/v1/rpc/set_eyra_memory_consent');
  assert.deepEqual(JSON.parse(f.calls[0].init.body), { p_enabled:true });
  for (const receipt of [{...preference,user_id:other}, {...preference,long_term_memory_enabled:false}, [preference,preference]]) await assert.rejects(fixture([receipt]).api.consent(true));
});
test('insert and edit use representation receipts and owner-scoped writes', async () => {
  const f = fixture([[row],[row]]);
  assert.equal((await f.api.save({category:row.category,content:row.content})).id,id);
  assert.deepEqual(JSON.parse(f.calls[0].init.body), {user_id:owner,category:row.category,content:row.content});
  await f.api.save({id,category:row.category,content:row.content});
  assert.equal(f.calls[1].init.method,'PATCH');
  assert.equal(f.calls[1].url.searchParams.get('id'),'eq.'+id);
  assert.equal(f.calls[1].url.searchParams.get('user_id'),'eq.'+owner);
  assert.equal(f.calls[1].init.headers.prefer,'return=representation');
  for(const rows of [[],[{...row,user_id:other}],[{...row,id:other}],[{...row,content:'changed'}]]) await assert.rejects(fixture([rows]).api.save({id,category:row.category,content:row.content}));
});
test('deletion requires exact returned owner and ID even with consent disabled', async () => {
  const f=fixture([[{id,user_id:owner}]]);
  await f.api.remove(id);
  assert.equal(f.calls[0].init.method,'DELETE');
  assert.equal(f.calls[0].url.searchParams.get('user_id'),'eq.'+owner);
  for(const rows of [[],[{id,user_id:other}],[{id:other,user_id:owner}]]) await assert.rejects(fixture([rows]).api.remove(id));
});
test('invalid owner, consent, entry and ID do not dispatch', async () => {
  assert.throws(()=>fixture([],{ownerId:null}));
  const f=fixture([]);
  await assert.rejects(f.api.consent('true'));
  await assert.rejects(f.api.save({category:'unknown',content:'Research'}));
  await assert.rejects(f.api.save({category:'interest',content:'x'.repeat(2001)}));
  await assert.rejects(f.api.remove('invalid'));
  assert.equal(f.calls.length,0);
});
test('cancellation, schema absence and account changes never confirm private data', async () => {
  const controller = new AbortController(); controller.abort();
  const f=fixture([],{signal:controller.signal});
  await assert.rejects(f.api.read(),{name:'AbortError'});
  assert.equal(f.calls.length,0);
  await assert.rejects(fixture([Response.json({code:'42P01',message:'private data'},{status:404})]).api.read(),{code:'42P01'});
  await assert.rejects(fixture([Object.assign(new Error('private data'),{code:'SESSION_CHANGED'})]).api.consent(true),e=>e.code==='SESSION_CHANGED'&&!e.message.includes('private data'));
  const later=new AbortController();
  await assert.rejects(fixture([preference],{signal:later.signal,readJson:async response=>{later.abort();return response.json();}}).api.consent(true),{name:'AbortError'});
});
