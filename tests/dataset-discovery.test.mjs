import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDatasetSearchUrl, parseDatasetDiscovery, parseDatasetPage, searchPublicDatasets } from '../src/lib/dataset-discovery.mjs';
const dataset = (patch={})=>({type:'dois',attributes:{doi:'10.1234/EXAMPLE',types:{resourceTypeGeneral:'Dataset'},titles:[{title:'Public dataset'}],creators:[{name:'Researcher'}],rightsList:[{rights:'License recorded by provider'}],publicationYear:2024,...patch}});
test('DataCite queries remain on the official endpoint and are bounded',()=>{
 assert.equal(buildDatasetSearchUrl('climate & page[size]=999'),'https://api.datacite.org/dois?query=climate%20%26%20page%5Bsize%5D%3D999&resource-type-id=dataset&page%5Bsize%5D=12');
 assert.throws(()=>buildDatasetSearchUrl(' '));assert.throws(()=>buildDatasetSearchUrl('x'.repeat(201)));
});
test('dataset metadata retains DOI, rights and provenance without trusting arbitrary landing URLs',()=>{
 const r=parseDatasetDiscovery({data:[dataset({url:'javascript:alert(1)'})]});
 assert.equal(r.items[0].url,'https://doi.org/10.1234/example');assert.deepEqual(r.items[0].rights,['License recorded by provider']);assert.equal(r.partial,false);
});
test('invalid, non-dataset and duplicated DOI records are withheld, not invented',()=>{
 const r=parseDatasetDiscovery({data:[dataset(),dataset({doi:'10.1234/dup'}),dataset({doi:'10.1234/DUP'}),dataset({doi:'10.1234/../escape'}),dataset({types:{resourceTypeGeneral:'Text'}})]});
 assert.equal(r.items.length,1);assert.equal(r.partial,true);
 assert.throws(()=>parseDatasetDiscovery({data:[dataset({state:'registered'})]}));assert.throws(()=>parseDatasetDiscovery({data:Array(13).fill(dataset())}));
 assert.deepEqual(parseDatasetDiscovery({data:[]}),{items:[],partial:false});
});
test('public search omits credentials and handles failed provider response',async()=>{
 const fetcher=async(url,options)=>{assert.equal(options.credentials,'omit');assert.equal(options.referrerPolicy,'no-referrer');assert.equal(options.redirect,'error');assert.ok(url.startsWith('https://api.datacite.org/dois?'));return new Response(JSON.stringify({data:[dataset()]}));};
 const r=await searchPublicDatasets('topic',{fetcher});assert.equal(r.items.length,1);
 await assert.rejects(()=>searchPublicDatasets('topic',{fetcher:async()=>({ok:false,status:429})}),/429/);
});

test('metadata streams accept the exact byte limit and preserve multibyte text',async()=>{
 const raw=JSON.stringify({data:[dataset({titles:[{title:'Δεδομένα 🌍'}]})]});
 const prefix=new TextEncoder().encode(raw);
 const bytes=new Uint8Array(2_000_000).fill(32);bytes.set(prefix);
 const body=new ReadableStream({start(controller){
   // Split each byte of the short JSON prefix, including UTF-8 code points.
   for(const byte of prefix)controller.enqueue(Uint8Array.of(byte));
   controller.enqueue(bytes.subarray(prefix.length));controller.close();
 }});
 const result=await searchPublicDatasets('topic',{fetcher:async()=>new Response(body)});
 assert.equal(result.items[0].title,'Δεδομένα 🌍');
});
test('oversized streams are cancelled before consuming their remaining chunks',async()=>{
 let cancelled=false, pulls=0;
 const body=new ReadableStream({pull(controller){
   pulls++;
   controller.enqueue(new Uint8Array(1_000_001));
 },cancel(){cancelled=true;}});
 await assert.rejects(()=>searchPublicDatasets('topic',{fetcher:async()=>new Response(body)}),/byte limit/);
 assert.equal(cancelled,true);
 assert.ok(pulls<=3,'only bounded chunks plus possible stream prefetch');
 assert.equal(body.locked,false);
});
test('missing bodies and malformed UTF-8 never appear as successful empty metadata',async()=>{
 await assert.rejects(()=>searchPublicDatasets('topic',{fetcher:async()=>new Response(null,{status:204})}),/body is unavailable/);
 const bytes=Uint8Array.of(123,34,120,34,58,34,255,34,125);
 await assert.rejects(()=>searchPublicDatasets('topic',{fetcher:async()=>new Response(bytes)}),TypeError);
});
test('interrupted response is rejected and releases its reader lock',async()=>{
 let sent=false;
 const body=new ReadableStream({pull(controller){
   if(sent)controller.error(new Error('interrupted'));
   else {sent=true;controller.enqueue(new TextEncoder().encode('{"data":'));}
 }});
 await assert.rejects(()=>searchPublicDatasets('topic',{fetcher:async()=>new Response(body)}),/interrupted/);
 assert.equal(body.locked,false);
});

test('documented pagination is bounded, query-encoded, and never follows provider next links',async()=>{
  const url=buildDatasetSearchUrl('climate & page[number]=99',2);
  assert.equal(url,'https://api.datacite.org/dois?query=climate%20%26%20page%5Bnumber%5D%3D99&resource-type-id=dataset&page%5Bsize%5D=12&page%5Bnumber%5D=2');
  for(const page of [0,101,1.5,'2'])assert.throws(()=>buildDatasetSearchUrl('topic',page));
  const result=await searchPublicDatasets('topic',{page:2,fetcher:async(url,options)=>{
    assert.equal(url,buildDatasetSearchUrl('topic',2));assert.equal(options.credentials,'omit');
    return new Response(JSON.stringify({data:[dataset()],meta:{page:2,total:25,totalPages:3},links:{next:'https://untrusted.example/secret'}}));
  }});
  assert.equal(result.page,2);assert.equal(result.total,25);assert.equal(result.hasPrevious,true);assert.equal(result.hasNext,true);
  assert.equal('links' in result,false);
});
test('page boundaries and unknown or inconsistent metadata never establish complete coverage',()=>{
  const page=(p,total,totalPages,data=[dataset()])=>({data,meta:{page:p,total,totalPages}});
  assert.equal(parseDatasetPage(page(1,1,1)).hasNext,false);
  assert.equal(parseDatasetPage(page(3,25,3),3).hasNext,false);
  const capped=parseDatasetPage(page(100,2000,167),100);assert.equal(capped.hasNext,false);assert.equal(capped.pageLimitReached,true);
  const unknown=parseDatasetPage({data:[dataset()]});assert.equal(unknown.total,null);assert.equal(unknown.hasNext,false);
  assert.throws(()=>parseDatasetPage(page(1,25,3),2),/different page/);
  assert.throws(()=>parseDatasetPage({data:[dataset()]},2),/pagination metadata/);
  assert.throws(()=>parseDatasetPage(page(2,25,2),2),/pagination metadata/);
  assert.equal(parseDatasetPage(page(1,0,0,[])).total,0);
});
test('contradictory JSON:API record identity is withheld rather than replacing the DOI',()=>{
  const item=dataset();
  assert.throws(()=>parseDatasetDiscovery({data:[{...item,id:'10.1234/other'}]}));
  assert.equal(parseDatasetDiscovery({data:[{...item,id:'10.1234/EXAMPLE'}]}).items[0].doi,'10.1234/example');
});
