import test from 'node:test';
import assert from 'node:assert/strict';
import { requiredSchemaTables, buildPlatformSchemaAudit, evaluatePlatformSchemaAudit, SERVER_ONLY_TABLES, buildPlatformPrivilegeAudit, evaluatePlatformPrivilegeAudit } from '../scripts/platform-schema-audit.mjs';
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

const privilegeInventory={...inventory,additional_entities:[...inventory.additional_entities,...SERVER_ONLY_TABLES]};
const privilegeRows=()=>requiredSchemaTables(privilegeInventory).map(name=>({name,present:true,rls_enabled:true,anon_grant:false,authenticated_grant:!SERVER_ONLY_TABLES.includes(name)}));
test('privilege audit covers catalog grants without requiring server-only tables to be client-visible',()=>{
 const sql=buildPlatformPrivilegeAudit(privilegeInventory);
 assert.match(sql,/has_table_privilege\('anon'/);assert.match(sql,/has_any_column_privilege\('authenticated'/);
 assert.match(sql,/pg_catalog\.pg_class/);
 assert.throws(()=>buildPlatformPrivilegeAudit(inventory));
 const result=evaluatePlatformPrivilegeAudit(privilegeInventory,privilegeRows());
 assert.equal(result.metadata_check_passed,true);assert.equal(result.server_only_expected,7);
 assert.equal(result.target_identity_verified,false);assert.equal(result.hosted_acceptance_proven,false);assert.equal(result.production_authorized,false);
});
test('privilege audit blocks missing, RLS-disabled and exposed server-only tables',()=>{
 for(const key of ['anon_grant','authenticated_grant']){
   const rows=privilegeRows();rows.find(row=>row.name==='billing_entitlements')[key]=true;
   const result=evaluatePlatformPrivilegeAudit(privilegeInventory,rows);
   assert.deepEqual(result.server_only_exposed,['billing_entitlements']);assert.equal(result.metadata_check_passed,false);
 }
 const rows=privilegeRows();
 Object.assign(rows.find(row=>row.name==='billing_entitlements'),{present:false,rls_enabled:null,anon_grant:null,authenticated_grant:null});
 rows.find(row=>row.name==='life_tasks').rls_enabled=false;
 const result=evaluatePlatformPrivilegeAudit(privilegeInventory,rows);
 assert.deepEqual(result.server_only_missing,['billing_entitlements']);assert.deepEqual(result.rlsDisabled,['life_tasks']);assert.equal(result.metadata_check_passed,false);
});
test('privilege audit refuses missing, duplicated, malformed and contradictory catalog receipts',()=>{
 for(const rows of [privilegeRows().slice(1),privilegeRows().map(()=>privilegeRows()[0]),privilegeRows().map(row=>({...row,anon_grant:'false'})),privilegeRows().map(row=>({...row,present:false}))]){
   assert.throws(()=>evaluatePlatformPrivilegeAudit(privilegeInventory,rows));
 }
});


test('disposable PostgreSQL harness executes canonical privilege audit and rolls back negative controls', async()=>{
 const {readFileSync}=await import('node:fs');
 const runner=readFileSync(new URL('../scripts/integration/test-local-postgres.py',import.meta.url),'utf8');
 const block=runner.split('# Execute the canonical full-platform grant query')[1].split("assert_backend_preflight(True, 'canonical local schema')")[0];
 assert.match(block,/scripts\/check-platform-privileges\.mjs', '--sql'/);
 assert.match(block,/sql_database\('postgres', statement\)/);
 assert.match(block,/evaluatePlatformPrivilegeAudit as check/);
 assert.match(block,/BEGIN; .*ROLLBACK;/);
 for(const sql of ['grant select on public.billing_entitlements to anon','grant select(user_id) on public.billing_entitlements to authenticated','alter table public.eyra_memories disable row level security','alter table public.eyra_memory_preferences rename to eyra_memory_preferences_audit_fixture'])assert.ok(block.includes(sql));
 assert.match(block,/inspect_platform_privileges\(\) != platform_baseline/);
 assert.match(block,/hosted_acceptance_proven/);
 assert.doesNotMatch(block,/db push|--remote|https:\/\//);
});
