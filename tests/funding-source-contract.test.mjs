import test from 'node:test';
import assert from 'node:assert/strict';
import { readFundingSourceBundle } from '../src/lib/funding-source-contract.mjs';
import { summarizeFundingWatchlist } from '../src/lib/monitoring-source-summary.mjs';
test('official funding envelope distinguishes empty complete and partial coverage',()=>{
 for(const partial_results of [true,false]){
  const bundle={items:[],source:'Grants.gov',partial_results};
  assert.deepEqual(readFundingSourceBundle(bundle),{items:[],partial_results});
  assert.equal(summarizeFundingWatchlist(bundle).failedSources,partial_results?1:0);
 }
});
test('malformed provider envelopes fail consistently in shared contract and monitoring',()=>{
 for(const value of [null,{items:[]},{items:[],source:'',partial_results:false},{items:[],source:' padded ',partial_results:false},{items:[],source:'Grants.gov',partial_results:0},{items:[null],source:'Grants.gov',partial_results:false},{items:[[]],source:'Grants.gov',partial_results:false},{items:Array(1),source:'Grants.gov',partial_results:false}]){
  assert.throws(()=>readFundingSourceBundle(value),/coverage/);
  assert.throws(()=>summarizeFundingWatchlist(value),/coverage/);
 }
});
