import test from 'node:test';
import assert from 'node:assert/strict';
import { searchWorkspaceForOwner, currentSearchSnapshot } from '../src/lib/workspace-search-session.mjs';

const ownerId = 'owner-fixture';
const config = { ok:true, values:{VITE_SUPABASE_URL:'https://abcdefghijklmnopqrst.supabase.co/',VITE_SUPABASE_ANON_KEY:'fixture-public'} };
const payload = {total:1,page:1,page_size:20,items:[{id:'one',title:'Private note'}]};
const fixture = overrides => ({ownerId,config,options:{source:'Note',query:'climate'},request:async()=>({ok:true}),readJson:async()=>payload,...overrides});
test('private RPC uses the configured tenant and initiating account', async()=>{
  const result=await searchWorkspaceForOwner(fixture({request:async(url,init,owner)=>{
    assert.equal(url,'https://abcdefghijklmnopqrst.supabase.co/rest/v1/rpc/search_workspace_records');
    assert.equal(owner,ownerId);
    assert.equal(init.redirect,'error');
    assert.equal(init.cache,'no-store');
    assert.equal(init.headers.apikey,'fixture-public');
    assert.deepEqual(JSON.parse(init.body),{p_source:'Note',p_query:'climate',p_page:1,p_page_size:20});
    return {ok:true};
  }}));
  assert.equal(result.items[0].title,'Private note');
});
test('missing account or unverified configuration never dispatches a search',async()=>{
  let calls=0;
  const request=async()=>{calls++;return {ok:true}};
  await assert.rejects(searchWorkspaceForOwner(fixture({ownerId:null,request})),{code:'AUTH_REQUIRED'});
  await assert.rejects(searchWorkspaceForOwner(fixture({config:{ok:false},request})),{code:'SUPABASE_CONFIGURATION_ERROR'});
  assert.equal(calls,0);
});
test('account-bound request errors and cancellation during body read never return private results',async()=>{
  await assert.rejects(searchWorkspaceForOwner(fixture({request:async()=>{throw Object.assign(new Error('account changed'),{code:'SESSION_CHANGED'})}})),{code:'SESSION_CHANGED'});
  const controller=new AbortController();
  await assert.rejects(searchWorkspaceForOwner(fixture({
    options:{source:'Note',query:'climate',signal:controller.signal},
    readJson:async()=>{controller.abort(new Error('cancelled'));return payload;},
  })),/cancelled/);
});
test('a failed or malformed Data API response cannot appear as zero matches',async()=>{
  await assert.rejects(searchWorkspaceForOwner(fixture({request:async()=>({ok:false})})),{code:'SEARCH_FAILED'});
  await assert.rejects(searchWorkspaceForOwner(fixture({readJson:async()=>({})})),{code:'SEARCH_RESPONSE_INVALID'});
});
test('results are hidden immediately on query, source or page selection change',()=>{
  const pages={Note:1}, snapshot={query:'climate',source:'all',pages,sourcePages:{Note:payload}};
  assert.equal(currentSearchSnapshot(snapshot,'climate','all',pages),snapshot);
  assert.equal(currentSearchSnapshot(snapshot,'methods','all',pages),null);
  assert.equal(currentSearchSnapshot(snapshot,'climate','Note',pages),null);
  assert.equal(currentSearchSnapshot(snapshot,'climate','all',{Note:1}),null);
  assert.equal(currentSearchSnapshot(null,'climate','all',pages),null);
});
