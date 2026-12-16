import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeAgentActionReceipts } from '../src/lib/eyra-run-review.mjs';
test('agent review separates unresolved, failed and successful receipts',()=>{
 const r=summarizeAgentActionReceipts(['started','succeeded','failed','needs_review','unexpected'].map((status,i)=>({id:String(i),status})));
 assert.deepEqual(r,{started:1,succeeded:1,failed:1,needs_review:1,unknown:1,total:5,unresolved:3});
});
test('duplicate or invalid receipt identity cannot yield verified counts',()=>{
 assert.throws(()=>summarizeAgentActionReceipts([{id:'same',status:'succeeded'},{id:'same',status:'failed'}]));
 assert.throws(()=>summarizeAgentActionReceipts([{}]));
 assert.throws(()=>summarizeAgentActionReceipts(null));
});
