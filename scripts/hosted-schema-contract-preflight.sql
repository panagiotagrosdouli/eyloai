-- Read-only hosted metadata preflight. No application rows, credentials,
-- function execution, DDL, migration repair or changes to permissions.
WITH expected(kind,schema_name,object_name) AS (VALUES
('table','public','eyra_memory_preferences'),('table','public','eyra_memories'),('table','private','eylo_supervision_revision_counters'),
('column','public','eylo_peer_submissions.authorization_connection_id'),('column','public','eylo_peer_submissions.request_id'),
('function','public','apply_billing_entitlement'),('function','public','get_workspace_analytics'),('function','private','get_workspace_analytics_internal'),
('function','public','set_eyra_memory_consent'),('function','public','search_eyra_memory'),('function','private','require_eyra_memory_consent'),('function','private','verify_eyra_memory_account_deletion'),
('function','private','eylo_bind_peer_connection'),('function','private','eylo_lock_review_connection'),('function','private','eylo_reserve_supervision_revision'),
('function','public','save_onboarding_life_goal'),('function','public','search_learning_records'),('function','public','submit_supervision_snapshot'),
('index','public','eyra_agent_actions_run_user_fk_idx'),('index','public','eyra_messages_conversation_user_fk_idx'),('index','public','grant_applications_saved_opportunity_user_fk_idx'),('index','public','grant_applications_project_user_fk_idx'),('index','public','meeting_participants_invited_by_fk_idx'),('index','public','life_goals_onboarding_identity_idx'),('index','public','learning_courses_workspace_search_idx'),('index','public','learning_lessons_workspace_search_idx'),('index','public','eylo_peer_submissions_connection_idx'),('index','public','eylo_peer_submissions_request_identity_idx')),
objects AS (
SELECT kind,schema_name,object_name,CASE
WHEN kind IN ('table','index') THEN EXISTS(SELECT 1 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname=expected.schema_name AND c.relname=expected.object_name AND ((kind='table' AND c.relkind IN ('r','p')) OR (kind='index' AND c.relkind IN ('i','I'))))
WHEN kind='column' THEN EXISTS(SELECT 1 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace JOIN pg_catalog.pg_attribute a ON a.attrelid=c.oid WHERE n.nspname=expected.schema_name AND c.relname=split_part(object_name,'.',1) AND c.relkind IN ('r','p') AND a.attname=split_part(object_name,'.',2) AND a.attnum>0 AND NOT a.attisdropped)
WHEN kind='function' THEN EXISTS(SELECT 1 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname=expected.schema_name AND p.proname=expected.object_name AND p.prokind='f')
END AS present FROM expected),
wanted(name,args) AS (VALUES ('accept_eylo_team_invite','uuid'),('set_eylo_team_member_role','uuid, uuid, text'),('remove_eylo_team_member','uuid, uuid'),('complete_recurring_life_task','uuid, timestamp with time zone'),('create_research_project_with_papers','text, text, text, jsonb'),('apply_billing_entitlement','text, text, bigint, uuid, text, text, text, text, timestamp with time zone'),('save_eyra_conversation_snapshot','text, jsonb, uuid')),
rpcs AS (
SELECT w.name,w.args,p.oid IS NOT NULL AS present, CASE WHEN p.oid IS NOT NULL THEN p.prosecdef END AS security_definer, CASE WHEN p.oid IS NOT NULL THEN has_function_privilege('anon',p.oid,'EXECUTE') END AS anon_execute,CASE WHEN p.oid IS NOT NULL THEN has_function_privilege('authenticated',p.oid,'EXECUTE') END AS authenticated_execute,CASE WHEN p.oid IS NOT NULL THEN has_function_privilege('service_role',p.oid,'EXECUTE') END AS service_execute FROM wanted w LEFT JOIN pg_catalog.pg_proc p ON p.oid=to_regprocedure(format('public.%I(%s)',w.name,w.args)) AND p.prokind='f')
SELECT jsonb_build_object(
 'objects', (SELECT jsonb_agg(to_jsonb(o) ORDER BY kind,schema_name,object_name) FROM objects o),
 'rpcs', (SELECT jsonb_agg(to_jsonb(r) ORDER BY name) FROM rpcs r)
) AS schema_contract_report;
