-- PROPOSAL ONLY: not a migration. Do not apply to a hosted database.
-- Generate a proper migration and run disposable PostgreSQL/RLS/concurrency
-- acceptance before enabling EYRA_QUEUE_STORAGE_ENABLED.
create table public.eyra_queue_jobs (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  tool text not null check (tool in ('project.list','tasks.list','calendar.list_events','library.list_papers')),
  not_before_ms bigint not null check (not_before_ms between 0 and 9007199254740991),
  status text not null check (status in ('awaiting_approval','queued','running','cancelled','completed','needs_review')),
  version bigint not null check (version between 0 and 9007199254740991),
  lease_id uuid,
  lease_until_ms bigint check (lease_until_ms between 0 and 9007199254740991),
  primary key(user_id,request_id),
  check ((status = 'running' and lease_id is not null and lease_until_ms is not null)
    or (status <> 'running' and lease_id is null and lease_until_ms is null))
);
create index eyra_queue_jobs_due on public.eyra_queue_jobs(not_before_ms,user_id,request_id) where status='queued';
alter table public.eyra_queue_jobs enable row level security;
revoke all on public.eyra_queue_jobs from public,anon,authenticated;
grant select,insert,update on public.eyra_queue_jobs to service_role;
-- Intentionally no direct browser access. Backend validates verified owner.
-- This draft does not enforce transitions at DB level or implement worker
-- claiming, revocable grants, quotas, retention, or result delivery.
