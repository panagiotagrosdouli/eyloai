import test from 'node:test';
import assert from 'node:assert/strict';
import { parseReferenceRis, importedReferenceSearchPath } from '../src/lib/reference-import.mjs';
const record='TY  - JOUR\nTI  - Study\nAU  - Doe, A\nPY  - 2024/01/01\nDO  - https://doi.org/10.1234/EXAMPLE\nUR  - https://private.example/?token=secret\nER  - ';
test('RIS metadata preview ignores URL fields and preserves duplicate DOI warnings',()=>{
 const r=parseReferenceRis(record+'\n'+record);
 assert.equal(r.records.length,2);assert.equal(r.records[0].doi,'10.1234/example');assert.deepEqual(r.records[0].authors,['Doe, A']);assert.equal(r.records[0].year,'2024');assert.equal(r.records[0].duplicateDoi,true);
 assert.ok(!JSON.stringify(r).includes('secret'));assert.equal(importedReferenceSearchPath(r.records[0]),'/discover?q=10.1234%2Fexample');
});
test('RIS preview accepts CRLF and title continuation, reports omitted untitled record',()=>{
 const r=parseReferenceRis('TY  - JOUR\r\nTI  - First\r\n  continuation\r\nER  - \r\nTY  - GEN\r\nER  - ');
 assert.equal(r.records[0].title,'First continuation');assert.equal(r.skipped,1);
});
test('bounded RIS rejects malformed, incomplete or conflicting data',()=>{
 for(const value of ['TY  - JOUR\nTI  - X','TI  - X\nER  - ',record.replace('ER  - ','DO  - 10.1234/different\nER  - '),Array(101).fill(record).join('\n'),'x'.repeat(262145)])assert.throws(()=>parseReferenceRis(value));
 assert.equal(importedReferenceSearchPath({title:'a & b',doi:'javascript:alert(1)'}),'/discover?q=a%20%26%20b');
});
