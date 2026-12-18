import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EXPECTED_OBJECTS, RPC_CONTRACTS, evaluateHostedSchemaContract } from '../scripts/check-hosted-schema-contract.mjs';
function fixture(){return {objects:EXPECTED_OBJECTS.map(([kind,schema_name,object_name])=>({kind,schema_name,object_name,present:true})),rpcs:RPC_CONTRACTS.map(([name,args,security_definer,authenticated_execute,service])=>({name,args,present:true,security_definer,anon_execute:false,authenticated_execute,service_execute:service??false}))};}
test('SQL and evaluator inventory match',()=>{
  const sql=readFileSync(new URL('../scripts/hosted-schema-contract-preflight.sql',import.meta.url),'utf8');
  assert.equal(EXPECTED_OBJECTS.length,28);assert.equal(RPC_CONTRACTS.length,7);
  for(const entry of EXPECTED_OBJECTS)assert.ok(sql.includes("('"+entry.join("','")+"')"));
  for(const [name,args] of RPC_CONTRACTS)assert.ok(sql.includes("('"+name+"','"+args+"')"));
});
test('complete metadata is still not authorization',()=>{
  const r=evaluateHostedSchemaContract([{schema_contract_report:fixture()}]);
  assert.equal(r.metadata_passed,true);assert.equal(r.production_authorized,false);
  assert.equal(r.remote_application_authorized,false);assert.equal(r.hosted_acceptance_required,true);
});
test('missing objects and exact RPC signatures reported independently',()=>{
  const f=fixture();f.objects[0].present=false;
  f.rpcs[0]={name:f.rpcs[0].name,args:f.rpcs[0].args,present:false,security_definer:null,anon_execute:null,authenticated_execute:null,service_execute:null};
  const r=evaluateHostedSchemaContract(f);
  assert.equal(r.metadata_passed,false);assert.equal(r.missing_objects.length,1);assert.equal(r.missing_rpcs.length,1);assert.deepEqual(r.errors,[]);
});
test('incomplete duplicate foreign or nonboolean inventory fails closed',()=>{
  for(const mutate of [f=>f.objects.pop(),f=>f.rpcs.push(f.rpcs[0]),f=>{f.objects[0].schema_name='foreign';},f=>{f.objects[0].present='true';},f=>{f.rpcs[0].args='text';}]){
    const f=fixture();mutate(f);const r=evaluateHostedSchemaContract(f);
    assert.equal(r.metadata_passed,false);assert.ok(r.errors.length);
  }
});
test('unsafe role grants or unexpected security mode blocks readiness',()=>{
  for(const [name,key,value] of [['accept_eylo_team_invite','anon_execute',true],['accept_eylo_team_invite','security_definer',false],['apply_billing_entitlement','authenticated_execute',true],['apply_billing_entitlement','service_execute',false],['save_eyra_conversation_snapshot','service_execute',true]]){
    const f=fixture();f.rpcs.find(x=>x.name===name)[key]=value;
    const r=evaluateHostedSchemaContract(f);assert.equal(r.metadata_passed,false);assert.equal(r.unsafe_rpcs.length,1);
  }
});
