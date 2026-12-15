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
-- No direct browser access, UPDATE, DELETE or approval capability.
-- Server validates immutable plan input/hash and verified authenticated owner.
-- This does not reserve step IDs, authorize dispatch or provide a transactional
-- snapshot of run/action receipts. Those require separate reviewed contracts.
