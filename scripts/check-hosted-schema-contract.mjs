import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
// Metadata is not authorization. Offline evaluator for hosted-schema-contract-preflight.sql.
export const EXPECTED_OBJECTS = [
  [
    "table",
    "public",
    "eyra_memory_preferences"
  ],
  [
    "table",
    "public",
    "eyra_memories"
  ],
  [
    "table",
    "private",
    "eylo_supervision_revision_counters"
  ],
  [
    "column",
    "public",
    "eylo_peer_submissions.authorization_connection_id"
  ],
  [
    "column",
    "public",
    "eylo_peer_submissions.request_id"
  ],
  [
    "function",
    "public",
    "apply_billing_entitlement"
  ],
  [
    "function",
    "public",
    "get_workspace_analytics"
  ],
  [
    "function",
    "private",
    "get_workspace_analytics_internal"
  ],
  [
    "function",
    "public",
    "set_eyra_memory_consent"
  ],
  [
    "function",
    "public",
    "search_eyra_memory"
  ],
  [
    "function",
    "private",
    "require_eyra_memory_consent"
  ],
  [
    "function",
    "private",
    "verify_eyra_memory_account_deletion"
  ],
  [
    "function",
    "private",
    "eylo_bind_peer_connection"
  ],
  [
    "function",
    "private",
    "eylo_lock_review_connection"
  ],
  [
    "function",
    "private",
    "eylo_reserve_supervision_revision"
  ],
  [
    "function",
    "public",
    "save_onboarding_life_goal"
  ],
  [
    "function",
    "public",
    "search_learning_records"
  ],
  [
    "function",
    "public",
    "submit_supervision_snapshot"
  ],
  [
    "index",
    "public",
    "eyra_agent_actions_run_user_fk_idx"
  ],
  [
    "index",
    "public",
    "eyra_messages_conversation_user_fk_idx"
  ],
  [
    "index",
    "public",
    "grant_applications_saved_opportunity_user_fk_idx"
  ],
  [
    "index",
    "public",
    "grant_applications_project_user_fk_idx"
  ],
  [
    "index",
    "public",
    "meeting_participants_invited_by_fk_idx"
  ],
  [
    "index",
    "public",
    "life_goals_onboarding_identity_idx"
  ],
  [
    "index",
    "public",
    "learning_courses_workspace_search_idx"
  ],
  [
    "index",
    "public",
    "learning_lessons_workspace_search_idx"
  ],
  [
    "index",
    "public",
    "eylo_peer_submissions_connection_idx"
  ],
  [
    "index",
    "public",
    "eylo_peer_submissions_request_identity_idx"
  ]
];
// name, exact identity args, SECURITY DEFINER, authenticated EXECUTE, service EXECUTE (null = not asserted)
export const RPC_CONTRACTS = [
  [
    "accept_eylo_team_invite",
    "uuid",
    true,
    true,
    null
  ],
  [
    "set_eylo_team_member_role",
    "uuid, uuid, text",
    true,
    true,
    null
  ],
  [
    "remove_eylo_team_member",
    "uuid, uuid",
    true,
    true,
    null
  ],
  [
    "complete_recurring_life_task",
    "uuid, timestamp with time zone",
    true,
    true,
    null
  ],
  [
    "create_research_project_with_papers",
    "text, text, text, jsonb",
    true,
    true,
    null
  ],
  [
    "apply_billing_entitlement",
    "text, text, bigint, uuid, text, text, text, text, timestamp with time zone",
    false,
    false,
    true
  ],
  [
    "save_eyra_conversation_snapshot",
    "text, jsonb, uuid",
    false,
    true,
    false
  ]
];
export function evaluateHostedSchemaContract(input){
  const report=Array.isArray(input)&&input.length===1?input[0]?.schema_contract_report:input;
  const errors=[], missingObjects=[], missingRpcs=[], unsafeRpcs=[];
  function inventory(rows,keys,key,kind){
    const map=new Map();
    if(!Array.isArray(rows)){errors.push('invalid_'+kind+'_inventory');return map;}
    for(const row of rows){
      const k=key(row);
      if(!keys.has(k)||map.has(k)||typeof row?.present!=='boolean'){errors.push('invalid_or_duplicate_'+kind);continue;}
      map.set(k,row);
    }
    return map;
  }
  const objectRows=inventory(report?.objects,new Set(EXPECTED_OBJECTS.map(x=>JSON.stringify(x))),x=>JSON.stringify([x?.kind,x?.schema_name,x?.object_name]),'object');
  const rpcRows=inventory(report?.rpcs,new Set(RPC_CONTRACTS.map(x=>JSON.stringify(x.slice(0,2)))),x=>JSON.stringify([x?.name,x?.args]),'rpc');
  for(const entry of EXPECTED_OBJECTS){
    const [kind,schema,name]=entry,row=objectRows.get(JSON.stringify(entry)),label=kind+':'+schema+'.'+name;
    if(!row)errors.push('unreported_'+label);
    else if(!row.present)missingObjects.push(label);
  }
  for(const [name,args,definer,authenticated,service] of RPC_CONTRACTS){
    const row=rpcRows.get(JSON.stringify([name,args])),label=name+'('+args+')';
    if(!row){errors.push('unreported_rpc:'+label);continue;}
    const fields=['security_definer','anon_execute','authenticated_execute','service_execute'];
    if(!row.present){missingRpcs.push(label);if(fields.some(k=>row[k]!==null))errors.push('invalid_absent_rpc:'+label);continue;}
    if(fields.some(k=>typeof row[k]!=='boolean')||row.security_definer!==definer||row.anon_execute!==false||row.authenticated_execute!==authenticated||(service!==null&&row.service_execute!==service))unsafeRpcs.push(label);
  }
  return {metadata_passed:errors.length===0&&missingObjects.length===0&&missingRpcs.length===0&&unsafeRpcs.length===0,errors,missing_objects:missingObjects,missing_rpcs:missingRpcs,unsafe_rpcs:unsafeRpcs,hosted_acceptance_required:true,production_authorized:false,remote_application_authorized:false};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 3) throw Error('Expected one JSON report path');
    const result = evaluateHostedSchemaContract(JSON.parse(await readFile(process.argv[2], 'utf8')));
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = result.metadata_passed ? 0 : 1;
  } catch {
    console.error('Invalid or missing hosted schema metadata report. No database operation attempted.');
    process.exitCode = 2;
  }
}
