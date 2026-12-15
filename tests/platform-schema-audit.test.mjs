import test from 'node:test';
import assert from 'node:assert/strict';
import { requiredSchemaTables, buildPlatformSchemaAudit, evaluatePlatformSchemaAudit } from '../scripts/platform-schema-audit.mjs';
const inventory = {products:Array.from({length:77},(_,i)=>({id:i+1,supabase_entities:i===0?['life_tasks']:[]})),additional_entities:['eyra_memories','life_tasks']};
const row = (name, present=true, rls_enabled=true)=>({name,present,rls_enabled:present?rls_enabled:null,rls_forced:present?false:null});
test('deduplicates all required entity names and generates a catalog-only SELECT',()=>{
 assert.deepEqual(requiredSchemaTables(inventory),['eyra_memories','life_tasks']);
 const sql=buildPlatformSchemaAudit(inventory);
 assert.match(sql,/pg_catalog\.pg_class/);assert.match(sql,/pg_catalog\.pg_namespace/);assert.match(sql,/relrowsecurity/);assert.doesNotMatch(sql,/INSERT|UPDATE|DELETE|ALTER|DROP/i);
 assert.throws(()=>buildPlatformSchemaAudit({...inventory,additional_entities:["x'); DROP TABLE life_tasks;--"]}));
});
test('metadata presence and RLS are independently reported and never authorize release',()=>{
 const partial=evaluatePlatformSchemaAudit(inventory,[row('life_tasks',true,false),row('eyra_memories',false)]);
 assert.deepEqual(partial.missing,['eyra_memories']);assert.deepEqual(partial.rlsDisabled,['life_tasks']);assert.equal(partial.metadata_check_passed,false);
 const pass=evaluatePlatformSchemaAudit(inventory,[row('life_tasks'),row('eyra_memories')]);
 assert.equal(pass.metadata_check_passed,true);assert.equal(pass.hosted_acceptance_proven,false);assert.equal(pass.production_authorized,false);
});
test('refuses incomplete, duplicate, foreign and contradictory inventory records',()=>{
 for(const rows of [[row('life_tasks')],[row('life_tasks'),row('life_tasks')],[row('life_tasks'),row('foreign')],[row('life_tasks'),{...row('eyra_memories',false),rls_enabled:true}]])assert.throws(()=>evaluatePlatformSchemaAudit(inventory,rows));
 assert.throws(()=>requiredSchemaTables({...inventory,products:inventory.products.slice(1)}));
});
