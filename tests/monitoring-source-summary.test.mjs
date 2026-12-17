import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeScholarlyWatchlist, summarizeFundingWatchlist, watchlistCheckPatch } from '../src/lib/monitoring-source-summary.mjs';
const ok=value=>({status:'fulfilled',value}), fail={status:'rejected'};
test('failed scholarly providers are not silently treated as valid empty results',()=>{
 const literature=ok({papers:[],source_status:[{id:'one',status:'unavailable'},{id:'two',status:'available'}]});
 const result=summarizeScholarlyWatchlist([literature,fail,ok([])]);
 assert.equal(result.failedSources,2);assert.deepEqual(result.papers,[]);
 assert.throws(()=>summarizeScholarlyWatchlist([ok({papers:[],source_status:[{id:'one',status:'unavailable'}]}),fail,fail]));
 assert.throws(()=>summarizeScholarlyWatchlist([ok({papers:[]}),fail,fail]));
});
test('successful empty retrieval remains distinguishable from partial funding coverage',()=>{
 assert.equal(summarizeScholarlyWatchlist([ok({papers:[],source_status:[{id:'one',status:'available'}]}),ok([]),ok([])]).failedSources,0);
 assert.equal(summarizeFundingWatchlist({items:[],partial_results:true,source:'Grants.gov'}).failedSources,1);
 assert.throws(()=>summarizeFundingWatchlist({items:[]}));
});
test('partial monitoring does not replace last successful check time',()=>{
 const date='2026-12-15T10:00:00Z';
 const partial=watchlistCheckPatch(1,2,date);
 assert.equal(partial.lastCheckStatus,'partial');assert.equal(partial.lastCheckedAt,undefined);
 assert.equal(watchlistCheckPatch(0,0,date).lastCheckedAt,date);
 assert.throws(()=>watchlistCheckPatch(-1,0,date));
});

test('anonymous or malformed provider identities cannot establish successful source coverage', () => {
  for (const id of [undefined, null, '', ' ', ' padded ', 42, {}]) {
    const literature = ok({ papers: [{ title: 'Unattributed result' }], source_status: [{ id, status: 'available' }] });
    assert.throws(() => summarizeScholarlyWatchlist([literature, fail, fail]), /No research source/);
    const partial = summarizeScholarlyWatchlist([literature, ok([]), fail]);
    assert.deepEqual(partial.papers, []);
    assert.equal(partial.failedSources, 2);
  }
});
