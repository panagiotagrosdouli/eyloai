import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { privateCredentialFindings } from '../server/public-env.mjs';
import { buildProductEngineeringStatusSnapshot, summarizeProductEngineering } from '../src/lib/product-engineering-status.mjs';
const row=(id,status,known_blockers=[])=>({id,name:'Product '+id,status,known_blockers});
test('incomplete status never implies implementation and blockers remain independent',()=>{
 const snapshot=buildProductEngineeringStatusSnapshot({products:[row(1,'incomplete'),row(2,'COMPLETE',['Hosted acceptance']),row(3,'Partially implemented',['CI pending']),row(4,'unknown complete-ish')]});
 assert.deepEqual(snapshot.products.map(p=>p.implementationStage),['IN DEVELOPMENT','IMPLEMENTED','IN DEVELOPMENT','NOT STARTED']);
 assert.deepEqual(snapshot.products.map(p=>p.status),['IN DEVELOPMENT','BLOCKED','BLOCKED','NOT STARTED']);
 assert.deepEqual(summarizeProductEngineering(snapshot),{expected:77,recorded:4,missing:73,blocked:2,notStarted:1,inDevelopment:2,implemented:1});
});
test('ambiguous and malformed rows fail closed instead of being silently dropped',()=>{
 for(const rows of [[row(1,'complete'),row(1,'partial')],[row(78,'complete')],[row(0,'complete')],[row('1','complete')],[row(1,'complete'),null],[{id:2,name:' '}],[]])assert.equal(buildProductEngineeringStatusSnapshot({products:rows}),null);
});
test('partial inventory explicitly reports absent identifiers and does not infer acceptance',()=>{
 const snapshot=buildProductEngineeringStatusSnapshot({products:[row(77,'implemented')]});
 assert.equal(snapshot.missingIds.length,76);assert.equal(snapshot.missingIds[0],1);assert.equal(snapshot.missingIds.at(-1),76);
 assert.equal(snapshot.products[0].pullRequestStatus,'UNVERIFIED — live GitHub state must be refreshed');
 assert.equal(summarizeProductEngineering(null),null);
});

test('roadmap projection preserves all product status data without bundling unrelated historical evidence',()=>{
 const matrix=JSON.parse(readFileSync(new URL('../docs/integration/product-matrix.json',import.meta.url),'utf8'));
 const {products,scope,audited_main_commit,inventory_commit}=matrix;
 const projection={products,scope,audited_main_commit,inventory_commit};
 const full=buildProductEngineeringStatusSnapshot(matrix);
 assert.equal(full.productCount,77);
 assert.deepEqual(buildProductEngineeringStatusSnapshot(projection),full);
 assert.deepEqual(privateCredentialFindings(JSON.stringify(projection)),[]);
 const source=readFileSync(new URL('../src/pages/MasterDevelopmentRoadmap.jsx',import.meta.url),'utf8');
 assert.match(source,/import\s*\{\s*products, scope, audited_main_commit, inventory_commit\s*\}\s*from\s*['"]\.\.\/\.\.\/docs\/integration\/product-matrix\.json['"]/);
});
