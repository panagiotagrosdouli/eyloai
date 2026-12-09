import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateBackendContract } from '../scripts/check-backend-contract-readiness.mjs';

const names = ['accept_eylo_team_invite(uuid)','set_eylo_team_member_role(uuid,uuid,text)','remove_eylo_team_member(uuid,uuid)','complete_recurring_life_task(uuid,timestamptz)','delete_life_habit_series(uuid)','create_research_project_with_papers(text,text,text,jsonb)','set_eyra_memory_consent(boolean)','search_eyra_memory(text,integer)','save_onboarding_life_goal(uuid,text,text)','search_learning_records(text,text,integer,integer)','submit_supervision_snapshot(uuid,uuid,text,text)'];
function fixture() {
  return {
    schema_version: 1,
    rpcs: Object.fromEntries(names.map(name => ['public.' + name, {present:true,authenticated_execute:true,anon_execute:false}])),
    memory_tables: Object.fromEntries(['public.eyra_memories','public.eyra_memory_preferences'].map(name => [name,{present:true,rls_enabled:true}])),
    supervision_columns: {authorization_connection_id:true,request_id:true},
  };
}
test('complete metadata is not production authorization', () => {
  assert.deepEqual(evaluateBackendContract(fixture()), {metadata_passed:true,failures:[],production_authorized:false});
});
test('missing RPC, anonymous access, disabled RLS and absent column fail closed', () => {
  const report = fixture();
  delete report.rpcs['public.' + names[0]];
  report.rpcs['public.' + names[1]].anon_execute = true;
  report.memory_tables['public.eyra_memories'].rls_enabled = false;
  delete report.supervision_columns.request_id;
  assert.equal(evaluateBackendContract(report).failures.length,4);
  assert.equal(evaluateBackendContract(report).metadata_passed,false);
});
test('empty or malformed evidence cannot pass', () => {
  for (const value of [null, {}, [], {schema_version:1}, {schema_version:'1'}]) {
    assert.equal(evaluateBackendContract(value).metadata_passed,false);
  }
});

test('habit series deletion must exist and deny anonymous execution', () => {
  const name = 'public.delete_life_habit_series(uuid)';
  const report = fixture();
  delete report.rpcs[name];
  assert.deepEqual(evaluateBackendContract(report).failures, [name]);
  report.rpcs[name] = {present:true,authenticated_execute:true,anon_execute:true};
  assert.deepEqual(evaluateBackendContract(report).failures, [name]);
});
