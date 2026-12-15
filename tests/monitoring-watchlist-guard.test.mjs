import test from 'node:test';
import assert from 'node:assert/strict';
import { isCurrentActiveWatchlist } from '../src/lib/monitoring-watchlist-guard.mjs';
const request = { id:'watch-a', query:'methods', type:'topic' };
const active = {...request,active:true};
test('manual watchlist guard accepts only a unique unchanged active snapshot',()=>{
  assert.equal(isCurrentActiveWatchlist([active],request),true);
  assert.equal(isCurrentActiveWatchlist([{...active,lastCheckedAt:'2026-12-15'}],request),true);
  for(const rows of [[],[null],[{...active,active:false}],[{...active,active:'true'}],[{...active,query:'new'}],[{...active,type:'funding program'}],[active,active],null]) assert.equal(isCurrentActiveWatchlist(rows,request),false);
});
test('invalid request identity cannot start or commit a manual scan',()=>{
  for(const value of [null,{}, {...request,id:''},{...request,query:' '},{...request,type:null}])assert.equal(isCurrentActiveWatchlist([active],value),false);
});
