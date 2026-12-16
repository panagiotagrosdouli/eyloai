import test from 'node:test';
import assert from 'node:assert/strict';
import { recordedPubmedTarget, pubmedExactQuery, exactEuropePmcRecord } from '../src/lib/citation-pubmed-identity.mjs';
import { citationLookupTarget, verifyCitation, citationVerificationPresentation } from '../src/lib/citation-verification.mjs';
import { buildScholarlyQuery } from '../src/lib/scholarly-query.mjs';

// Synthetic records. These identifiers are test values, not verified papers.
const saved = { title: 'Synthetic Trial', authors: 'Alice van Vries', year: 2024, url: 'https://europepmc.org/article/MED/123' };
const row = { source: 'MED', id: '123', pmid: '123', pmcid: 'PMC456', title: 'Synthetic Trial', pubYear: '2024', authorList: { author: [{ lastName: 'van Vries' }] } };
const payload = record => ({ hitCount: 1, resultList: { result: [record] } });
const response = data => ({ ok: true, status: 200, json: async () => data });
test('explicit trusted identifier URLs only; no guessed saved IDs or lookalike domains', () => {
  for (const url of [saved.url, 'https://pubmed.ncbi.nlm.nih.gov/123/']) assert.deepEqual(recordedPubmedTarget({url}), {kind:'PMID',id:'123'});
  for (const url of ['https://pmc.ncbi.nlm.nih.gov/articles/PMC456/', 'https://europepmc.org/article/PMC/PMC456']) assert.deepEqual(recordedPubmedTarget({url}), {kind:'PMCID',id:'PMC456'});
  for (const url of ['https://europepmc.org.evil.test/article/MED/123', 'https://evil@europepmc.org/article/MED/123', 'https://europepmc.org:123/article/MED/123', 'https://europepmc.org/article/MED/00123', 'https://europepmc.org/article/MED/123/extra', 'https://europepmc.org/article/PPR/123', 'javascript:123', saved.url+'\n',saved.url+'?x=1']) assert.equal(recordedPubmedTarget({url}),null);
  assert.equal(recordedPubmedTarget({id:'123'}),null);
  assert.equal(citationLookupTarget({...saved,doi:'invalid'}),null);
  assert.deepEqual(citationLookupTarget({...saved,doi:'10.1234/fixture'}),{kind:'DOI',id:'10.1234/fixture',source:'Crossref'});
});
test('exact queries stay intact in the existing scholarly proxy query builder', () => {
  const target=recordedPubmedTarget(saved);
  assert.equal(pubmedExactQuery(target),'EXT_ID:123 AND SRC:MED');
  assert.equal(buildScholarlyQuery('europe_pmc',pubmedExactQuery(target)),pubmedExactQuery(target));
  assert.equal(pubmedExactQuery({kind:'PMID',id:'123 OR *'}),'');
});
test('non-DOI citation requests exact Europe PMC query and checks bibliographic fields', async () => {
  let calls=0;
  const result=await verifyCitation(saved, async (url,options)=>{
    calls++;
    const params=new URLSearchParams(url.split('?')[1]);
    assert.equal(params.get('provider'),'europe_pmc');
    assert.equal(params.get('q'),'EXT_ID:123 AND SRC:MED');
    assert.equal(params.get('limit'),'2');
    assert.equal(options.headers.accept,'application/json');
    return response(payload(row));
  });
  assert.equal(calls,1);
  assert.equal(result.status,'Verified');
  assert.equal(result.source,'Europe PMC');
  assert.deepEqual(result.fields.map(f=>f.status),['match','match','match','match']);
  assert.match(result.note,/retraction status was not assessed/i);
  assert.equal(citationVerificationPresentation(result).label,'Metadata match only');
});
test('wrong, conflicting, ambiguous or absent exact IDs never verify even with matching titles', async () => {
  for (const data of [
    payload({...row,id:'999'}), payload({...row,pmid:'999'}), payload({...row,source:'PPR'}),
    {hitCount:2,resultList:{result:[row,row]}}, {hitCount:2,resultList:{result:[row]}}, {hitCount:0,resultList:{result:[]}},
  ]) {
    assert.equal(exactEuropePmcRecord(data,{kind:'PMID',id:'123'}),null);
    assert.equal((await verifyCitation(saved,async()=>response(data))).status,'Unverified');
  }
});
test('PMCID exact lookup works on a MED record or an explicitly matching PMC record', async () => {
  const pmc={...saved,url:'https://pmc.ncbi.nlm.nih.gov/articles/PMC456/'};
  const verified=await verifyCitation(pmc,async(url)=>{
    assert.equal(new URLSearchParams(url.split('?')[1]).get('q'),'PMCID:PMC456');
    return response(payload(row));
  });
  assert.equal(verified.status,'Verified');
  assert.equal(verified.fields[0].label,'PMCID');
  assert.equal((await verifyCitation(pmc,async()=>response(payload({...row,source:'PMC',id:'PMC456'})))).status,'Verified');
  assert.equal((await verifyCitation(pmc,async()=>response(payload({...row,pmcid:'PMC789'})))).status,'Unverified');
  assert.equal((await verifyCitation(pmc,async()=>response(payload({...row,source:'PMC',id:'PMC789'})))).status,'Unverified');
});
test('metadata disagreements, missing author details, and provider failures stay distinct', async () => {
  const result=await verifyCitation(saved,async()=>response(payload({...row,title:'Other',authorList:undefined})));
  assert.equal(result.status,'Partially verified');
  assert.deepEqual(result.fields.map(f=>f.status),['match','mismatch','match','unavailable']);
  await assert.rejects(verifyCitation(saved,async()=>({ok:false,status:429})),/rate limited/);
  await assert.rejects(verifyCitation(saved,async()=>({ok:false,status:503})),/failed \(503\)/);
  await assert.rejects(verifyCitation(saved,async()=>response({resultList:{result:[row]}})),/unreadable/);
  assert.equal((await verifyCitation({id:'123'},async()=>{throw Error('unexpected network request');})).status,'Unverified');
});
