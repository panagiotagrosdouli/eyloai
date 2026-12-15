import test from 'node:test';
import assert from 'node:assert/strict';
import { PATENT_SEARCH_SOURCES, buildPatentSearchLog } from '../src/lib/patent-search-log.mjs';
const input={provider:'epo',query:'solar cell AND coating',searchDate:'2026-12-15',publicationNumber:'EP 1234567 A1',notes:'User review pending'};
test('patent logs retain user-entered provenance and only the selected fixed source',()=>{
 const out=buildPatentSearchLog({...input,url:'https://malicious.example',projectId:'private-id'});
 assert.equal(out.source.url,PATENT_SEARCH_SOURCES[0].url);assert.equal(out.query,input.query);assert.equal(out.publicationNumber,input.publicationNumber);
 assert.ok(!JSON.stringify(out).includes('private-id'));assert.ok(!JSON.stringify(out).includes('malicious.example'));assert.ok(out.disclaimer.includes('freedom-to-operate'));
});
test('patent log rejects invalid source, date, limits and URL in publication number',()=>{
 for(const patch of [{provider:'fake'},{searchDate:'2026-02-30'},{query:' '},{query:'x'.repeat(501)},{notes:'x'.repeat(4001)},{publicationNumber:'https://patents.example/x'}])assert.throws(()=>buildPatentSearchLog({...input,...patch}));
});
