-- PROPOSAL ONLY: not a migration. Do not apply to a hosted database.
-- Verify in disposable PostgreSQL and generate a reviewed migration before
-- enabling EYRA_ORCHESTRATION_STORAGE_ENABLED.
create table public.eyra_orchestration_plans (
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_id uuid not null,
  plan_hash text not null check (plan_hash ~ '^[0-9a-f]{64}$'),
  plan_input jsonb not null check (jsonb_typeof(plan_input) = 'object'
    and octet_length(plan_input::text) <= 8192),
  created_at timestamptz not null default now(),
  primary key(user_id,plan_id)
);
alter table public.eyra_orchestration_plans enable row level security;
revoke all on public.eyra_orchestration_plans from public,anon,authenticated,service_role;
grant select,insert on public.eyra_orchestration_plans to service_role;
-- Created after the canonical Auth cascade grants: retain only the
-- referencing key read and cascade DELETE privileges, not plan content.
revoke all on public.eyra_orchestration_plans from supabase_auth_admin;
grant delete, select (user_id) on public.eyra_orchestration_plans to supabase_auth_admin;
-- No direct browser access, UPDATE, DELETE or approval capability.
-- Server validates immutable plan input/hash and verified authenticated owner.
-- This does not reserve step IDs or authorize dispatch. Ledger history can be
-- deleted; an absent receipt is not evidence that a step never executed.

-- Read a single statement snapshot of the exact saved plan and its receipt
-- identities. Requires the reviewed eyra_agent_runs/actions schema.
-- Never return response text or action outcomes. Limit 9 is an overflow
-- sentinel for the maximum 8-step plan; the server rejects excess receipts.
create function public.eyra_orchestration_snapshot(p_owner uuid, p_plan_id uuid, p_plan_hash text)
returns jsonb
language sql stable security invoker
set search_path = ''
as $$
  with selected_plan as (
    select user_id,plan_id,plan_hash,plan_input
    from public.eyra_orchestration_plans
    where user_id=p_owner and plan_id=p_plan_id and plan_hash=p_plan_hash
  ), request_ids as (
    select distinct (step->>'requestId')::uuid as request_id
    from selected_plan cross join lateral jsonb_array_elements(plan_input->'steps') as step
  ), bounded_runs as (
    select r.id,r.user_id,r.request_id,r.request_hash,r.status
    from public.eyra_agent_runs r join request_ids s on r.request_id=s.request_id
    where r.user_id=p_owner
    order by r.id limit 9
  ), bounded_actions as (
    select a.id,a.run_id,a.user_id,a.call_id,a.tool_name,a.arguments_hash,a.status
    from public.eyra_agent_actions a join bounded_runs r on a.run_id=r.id and a.user_id=r.user_id
    where a.user_id=p_owner
    order by a.id limit 9
  )
  select jsonb_build_object(
    'plan',to_jsonb(p),
    'runs',coalesce((select jsonb_agg(to_jsonb(r)) from bounded_runs r),'[]'::jsonb),
    'actions',coalesce((select jsonb_agg(to_jsonb(a)) from bounded_actions a),'[]'::jsonb)
  ) from selected_plan p;
$$;
revoke all on function public.eyra_orchestration_snapshot(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.eyra_orchestration_snapshot(uuid,uuid,text) to service_role;
-- A trusted host must independently authenticate the owner and retain the
-- expected fingerprint. This RPC cannot certify historical absence or approval.
