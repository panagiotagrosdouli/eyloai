import test from 'node:test';
import assert from 'node:assert/strict';
import { PATENT_SEARCH_SOURCES, buildPatentSearchLog, restorePatentSearchLog } from '../src/lib/patent-search-log.mjs';
const input={provider:'epo',query:'solar cell AND coating',searchDate:'2026-12-15',publicationNumber:'EP 1234567 A1',notes:'User review pending'};
test('patent logs retain user-entered provenance and only the selected fixed source',()=>{
 const out=buildPatentSearchLog({...input,url:'https://malicious.example',projectId:'private-id'});
 assert.equal(out.source.url,PATENT_SEARCH_SOURCES[0].url);assert.equal(out.query,input.query);assert.equal(out.publicationNumber,input.publicationNumber);
 assert.ok(!JSON.stringify(out).includes('private-id'));assert.ok(!JSON.stringify(out).includes('malicious.example'));assert.ok(out.disclaimer.includes('freedom-to-operate'));
});
test('patent log rejects invalid source, date, limits and URL in publication number',()=>{
 for(const patch of [{provider:'fake'},{searchDate:'2026-02-30'},{query:' '},{query:'x'.repeat(501)},{notes:'x'.repeat(4001)},{publicationNumber:'https://patents.example/x'}])assert.throws(()=>buildPatentSearchLog({...input,...patch}));
});

test('optional patent metadata is tied to a publication and explicitly unverified',()=>{
 const out=buildPatentSearchLog({...input,patentFamily:'Family 123',applicants:'Example University',inventors:'A. Researcher',jurisdiction:'EP',classification:'H01L',publicationDate:'2025-01-02',publicStatus:'Published application',statusAsOf:'2026-12-15',associatedResearch:'doi:10.1234/example',untrusted:'ignore'});
 assert.deepEqual(out.record,{patentFamily:'Family 123',applicants:'Example University',inventors:'A. Researcher',jurisdiction:'EP',classification:'H01L',publicStatus:'Published application',associatedResearch:'doi:10.1234/example',publicationDate:'2025-01-02',statusAsOf:'2026-12-15',provenance:'User-transcribed metadata; not independently verified.'});
 assert.equal(buildPatentSearchLog(input).record,undefined);
});
test('patent metadata rejects impossible or future-relative dates, incomplete status and missing identifier',()=>{
 for(const patch of [{publicationDate:'2026-02-30'},{publicationDate:'2026-12-16'},{publicStatus:'Published'},{statusAsOf:'2026-12-14'},{publicStatus:'Published',statusAsOf:'2026-12-16'},{publicationNumber:'',jurisdiction:'EP'},{inventors:'x'.repeat(501)},{jurisdiction:null}])assert.throws(()=>buildPatentSearchLog({...input,...patch}));
});

test('local patent export round trips as an unsaved draft without trusting provenance or identity',()=>{
 const original=buildPatentSearchLog({...input,publicStatus:'Published',statusAsOf:'2026-12-15',patentFamily:'F1',associatedResearch:'doi:10.1234/example'});
 const restored=restorePatentSearchLog(JSON.stringify({...original,projectId:'private',provenance:'Verified',record:{...original.record,provenance:'Verified'}}));
 assert.deepEqual(buildPatentSearchLog(restored),original);
 assert.ok(!JSON.stringify(restored).includes('private'));assert.ok(!JSON.stringify(restored).includes('Verified'));
 assert.deepEqual(buildPatentSearchLog(restorePatentSearchLog(JSON.stringify(buildPatentSearchLog(input)))),buildPatentSearchLog(input));
});
test('restore rejects malformed, foreign-source and contradictory logs without partially restoring',()=>{
 const original=buildPatentSearchLog(input);
 for(const value of [null,[],{...original,format:'other'},{...original,source:{...original.source,url:'https://example.invalid'}},{...original,record:[]},{...original,record:{statusAsOf:'2026-12-15'}},{...original,record:{inventors:null}},{...original,publicationNumber:'',record:{jurisdiction:'EP'}},{...original,searchDate:'2026-02-30'},{...original,notes:null}]){
   assert.throws(()=>restorePatentSearchLog(JSON.stringify(value)));
 }
 for(const text of ['{','x'.repeat(65537),'α'.repeat(40000)])assert.throws(()=>restorePatentSearchLog(text));
});
