-- EYRA explicit memory: metadata-only preflight. Never applies migrations.
-- Presence does not prove compatibility, RLS policy correctness, or release readiness.
-- Run only against an explicitly identified database. No user rows are read.
with objects as (
  select * from (values
    ('dependency', 'auth.users', to_regclass('auth.users') is not null),
    ('dependency', 'private.account_deletion_jobs', to_regclass('private.account_deletion_jobs') is not null),
    ('dependency', 'private.eylo_account_active()', to_regprocedure('private.eylo_account_active()') is not null),
    ('dependency', 'public.set_updated_date()', to_regprocedure('public.set_updated_date()') is not null),
    ('dependency', 'auth.uid()', to_regprocedure('auth.uid()') is not null),
    ('dependency', 'supabase_auth_admin role', exists(select 1 from pg_roles where rolname='supabase_auth_admin')),
    ('candidate', 'public.eyra_memories', to_regclass('public.eyra_memories') is not null),
    ('candidate', 'public.eyra_memory_preferences', to_regclass('public.eyra_memory_preferences') is not null),
    ('candidate', 'public.set_eyra_memory_consent(boolean)', to_regprocedure('public.set_eyra_memory_consent(boolean)') is not null),
    ('candidate', 'public.search_eyra_memory(text,integer)', to_regprocedure('public.search_eyra_memory(text,integer)') is not null),
    ('candidate', 'private.require_eyra_memory_consent()', to_regprocedure('private.require_eyra_memory_consent()') is not null),
    ('candidate', 'private.verify_eyra_memory_account_deletion()', to_regprocedure('private.verify_eyra_memory_account_deletion()') is not null)
  ) as v(kind, object_name, present)
), summary as (
  select count(*) filter (where kind='dependency' and present) as dependencies_present,
         count(*) filter (where kind='candidate' and present) as candidate_objects_present,
         jsonb_agg(to_jsonb(objects) order by kind, object_name) as evidence
  from objects
)
select jsonb_build_object(
  'migration_version','20261202120000',
  'dependencies_present', dependencies_present,
  'candidate_objects_present', candidate_objects_present,
  'decision', case
    when dependencies_present <> 6 then 'BLOCKED_MISSING_DEPENDENCY'
    when candidate_objects_present = 0 then 'ABSENT_REQUIRES_STAGING_REVIEW'
    when candidate_objects_present = 6 then 'PRESENT_REQUIRES_CONTRACT_VERIFICATION'
    else 'BLOCKED_PARTIAL_SCHEMA'
  end,
  'evidence', evidence,
  'migration_history_verified', false,
  'hosted_acceptance_proven', false,
  'production_application_authorized', false
) as preflight
from summary;
