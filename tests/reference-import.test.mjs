import test from 'node:test';
import assert from 'node:assert/strict';
import { parseReferenceRis, importedReferenceSearchPath, importedReferenceSearchQuery } from '../src/lib/reference-import.mjs';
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

test('long DOI never becomes a truncated different identifier',()=>{
 const doi='10.1234/'+'x'.repeat(250);
 const r=parseReferenceRis(record.replace('https://doi.org/10.1234/EXAMPLE',doi)).records[0];
 assert.equal(r.doi,doi);
 assert.deepEqual(importedReferenceSearchQuery(r),{query:'Study',kind:'title'});
 assert.equal(importedReferenceSearchPath(r),'/discover?q=Study');
 assert.throws(()=>importedReferenceSearchPath({doi}));
});
test('alternate-title continuation never corrupts the selected primary title',()=>{
 const r=parseReferenceRis('TY  - JOUR\nTI  - Primary\n  continuation\nT1  - Alternate\n  unrelated continuation\nER  - ');
 assert.equal(r.records[0].title,'Primary continuation');
});
test('invalid first DOI cannot silently become a conflicting valid DOI',()=>{
 assert.throws(()=>parseReferenceRis(record.replace('DO  - https://doi.org/10.1234/EXAMPLE','DO  - invalid\nDO  - 10.1234/example')));
});
test('bounded Unicode title query remains encodable',()=>{
 const title='x'.repeat(239)+'🙂';
 assert.ok(importedReferenceSearchPath({title}).endsWith('%EF%BF%BD'));
});
