// Offline, fail-closed evaluator for scripts/backend-contract-readiness.sql.
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const RPCS = [
  'accept_eylo_team_invite(uuid)', 'set_eylo_team_member_role(uuid,uuid,text)',
  'remove_eylo_team_member(uuid,uuid)', 'complete_recurring_life_task(uuid,timestamptz)',
  'delete_life_habit_series(uuid)',
  'create_research_project_with_papers(text,text,text,jsonb)', 'set_eyra_memory_consent(boolean)',
  'search_eyra_memory(text,integer)', 'save_onboarding_life_goal(uuid,text,text)',
  'search_learning_records(text,text,integer,integer)', 'submit_supervision_snapshot(uuid,uuid,text,text)',
].map(name => 'public.' + name);
const TABLES = ['public.eyra_memory_preferences', 'public.eyra_memories'];
const COLUMNS = ['authorization_connection_id', 'request_id'];

export function evaluateBackendContract(report) {
  const failures = [];
  if (report?.schema_version !== 1) failures.push('Invalid schema version');
  for (const name of RPCS) {
    const item = report?.rpcs?.[name];
    if (item?.present !== true || item?.authenticated_execute !== true || item?.anon_execute !== false) failures.push(name);
  }
  for (const name of TABLES) {
    const item = report?.memory_tables?.[name];
    if (item?.present !== true || item?.rls_enabled !== true) failures.push(name);
  }
  for (const name of COLUMNS) {
    if (report?.supervision_columns?.[name] !== true) failures.push('eylo_peer_submissions.' + name);
  }
  return { metadata_passed: failures.length === 0, failures, production_authorized: false };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 3) throw new Error('Expected one report path');
    const raw = JSON.parse(await readFile(process.argv[2], 'utf8'));
    const report = Array.isArray(raw) && raw.length === 1 ? raw[0]?.backend_contract_report : raw;
    const result = evaluateBackendContract(report);
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = result.metadata_passed ? 0 : 1;
  } catch {
    console.error('Invalid or missing backend metadata report. No database operation attempted.');
    process.exitCode = 2;
  }
}
