import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDatasetSearchUrl, parseDatasetDiscovery, searchPublicDatasets } from '../src/lib/dataset-discovery.mjs';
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
 const fetcher=async(url,options)=>{assert.equal(options.credentials,'omit');assert.equal(options.referrerPolicy,'no-referrer');assert.equal(options.redirect,'error');assert.ok(url.startsWith('https://api.datacite.org/dois?'));return {ok:true,text:async()=>JSON.stringify({data:[dataset()]})};};
 const r=await searchPublicDatasets('topic',{fetcher});assert.equal(r.items.length,1);
 await assert.rejects(()=>searchPublicDatasets('topic',{fetcher:async()=>({ok:false,status:429})}),/429/);
});
