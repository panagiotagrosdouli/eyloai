import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluateBackendContract } from '../scripts/check-backend-contract-readiness.mjs';

const names = ['accept_eylo_team_invite(uuid)','set_eylo_team_member_role(uuid,uuid,text)','remove_eylo_team_member(uuid,uuid)','complete_recurring_life_task(uuid,timestamptz)','create_research_project_with_papers(text,text,text,jsonb)','set_eyra_memory_consent(boolean)','search_eyra_memory(text,integer)','save_onboarding_life_goal(uuid,text,text)','search_learning_records(text,text,integer,integer)','submit_supervision_snapshot(uuid,uuid,text,text)'];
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

test('disposable PostgreSQL CI covers changes to imported backend upgrade helpers and metadata checks', () => {
  const workflow = readFileSync(new URL('../.github/workflows/eyra-schema-preflight.yml', import.meta.url), 'utf8');
  const paths = workflow.split('pull_request:')[1]?.split('workflow_dispatch:')[0] || '';
  for (const required of [
    'scripts/integration/*.py',
    'scripts/backend-contract-readiness.sql',
    'scripts/check-backend-contract-readiness.mjs',
    'tests/backend-contract-readiness.test.mjs',
  ]) {
    assert.ok(paths.split('\n').some(line => line.trim() === "- '" + required + "'"), required);
  }
  assert.match(workflow, /python3 scripts\/integration\/test-local-postgres\.py/);
});
