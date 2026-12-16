-- Metadata-only launch preflight. Run with a trusted database operator; no user rows or writes.
WITH expected(signature) AS (VALUES
 ('public.accept_eylo_team_invite(uuid)'),
 ('public.set_eylo_team_member_role(uuid,uuid,text)'),
 ('public.remove_eylo_team_member(uuid,uuid)'),
 ('public.complete_recurring_life_task(uuid,timestamptz)'),
 ('public.create_research_project_with_papers(text,text,text,jsonb)'),
 ('public.set_eyra_memory_consent(boolean)'),
 ('public.search_eyra_memory(text,integer)'),
 ('public.save_onboarding_life_goal(uuid,text,text)'),
 ('public.search_learning_records(text,text,integer,integer)'),
 ('public.submit_supervision_snapshot(uuid,uuid,text,text)')
), rpc AS (
 SELECT signature, p.oid FROM expected
 LEFT JOIN pg_catalog.pg_proc p ON p.oid=to_regprocedure(signature) AND p.prokind='f'
), memory(name) AS (VALUES ('public.eyra_memory_preferences'),('public.eyra_memories')),
memory_status AS (
 SELECT name, to_regclass(name) AS oid FROM memory
)
SELECT jsonb_build_object(
 'schema_version', 1,
 'rpcs', (SELECT jsonb_object_agg(signature,jsonb_build_object(
   'present',oid IS NOT NULL,
   'authenticated_execute',coalesce(has_function_privilege('authenticated',oid,'EXECUTE'),false),
   'anon_execute',coalesce(has_function_privilege('anon',oid,'EXECUTE'),false))) FROM rpc),
 'memory_tables', (SELECT jsonb_object_agg(name,jsonb_build_object(
   'present',c.oid IS NOT NULL,
   'rls_enabled',coalesce(c.relrowsecurity,false))) FROM memory_status m
   LEFT JOIN pg_catalog.pg_class c ON c.oid=m.oid AND c.relkind IN ('r','p')),
 'supervision_columns', (SELECT jsonb_object_agg(name,exists(
   SELECT 1 FROM pg_catalog.pg_class c
   JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
   JOIN pg_catalog.pg_attribute a ON a.attrelid=c.oid
   WHERE n.nspname='public' AND c.relname='eylo_peer_submissions'
   AND c.relkind IN ('r','p') AND a.attname=name AND a.attnum>0 AND NOT a.attisdropped))
   FROM (VALUES ('authorization_connection_id'),('request_id')) AS expected_columns(name))
) AS backend_contract_report;
