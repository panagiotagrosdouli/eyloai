import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeAgentActionReceipts, hasUniqueLedgerIdentities } from '../src/lib/eyra-run-review.mjs';
test('agent review separates unresolved, failed and successful receipts',()=>{
 const r=summarizeAgentActionReceipts(['started','succeeded','failed','needs_review','unexpected'].map((status,i)=>({id:String(i),status})));
 assert.deepEqual(r,{started:1,succeeded:1,failed:1,needs_review:1,unknown:1,total:5,unresolved:3});
});
test('duplicate or invalid receipt identity cannot yield verified counts',()=>{
 assert.throws(()=>summarizeAgentActionReceipts([{id:'same',status:'succeeded'},{id:'same',status:'failed'}]));
 assert.throws(()=>summarizeAgentActionReceipts([{}]));
 assert.throws(()=>summarizeAgentActionReceipts(null));
});

test('ledger identities accept bounded distinct UUIDs including empty history', () => {
  const id = 'a34ad3ee-283c-4bd0-8d85-77c5e0e40b1d';
  const another = 'b34ad3ee-283c-4bd0-8d85-77c5e0e40b1d';
  assert.equal(hasUniqueLedgerIdentities([], 20), true);
  assert.equal(hasUniqueLedgerIdentities([{id}, {id: another}], 2), true);
  assert.equal(hasUniqueLedgerIdentities([{id}, {id: another}], 1), false);
});
test('ledger identities reject malformed and duplicate UUIDs including case aliases', () => {
  const id = 'a34ad3ee-283c-4bd0-8d85-77c5e0e40b1d';
  for (const rows of [null, {}, [null], [[]], [{}], [{id: 'bad'}],
    [{id}, {id}], [{id}, {id: id.toUpperCase()}], Array(1)]) {
    assert.equal(hasUniqueLedgerIdentities(rows, 20), false);
  }
});
