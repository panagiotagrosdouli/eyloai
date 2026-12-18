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
revoke all on public.eyra_queue_jobs from public,anon,authenticated,service_role,supabase_auth_admin;
grant select,insert,update on public.eyra_queue_jobs to service_role;
-- Forward-created table: Auth may cascade account deletion, not read job content.
grant delete, select (user_id) on public.eyra_queue_jobs to supabase_auth_admin;
-- Intentionally no direct browser access. Backend validates verified owner.
-- Guard structural state transitions independently of the server CAS.
-- This does not authenticate approval, verify lease timing or authorize a tool.
create function public.eyra_guard_queue_transition() returns trigger
language plpgsql security invoker set search_path = '' as $queue_guard$
begin
  if tg_op = 'INSERT' then
    if new.status is distinct from 'awaiting_approval' or new.version is distinct from 0 then
      raise exception 'EYRA queue must begin awaiting approval' using errcode = '23514';
    end if;
    return new;
  end if;
  if new.user_id is distinct from old.user_id or new.request_id is distinct from old.request_id
     or new.tool is distinct from old.tool or new.not_before_ms is distinct from old.not_before_ms then
    raise exception 'EYRA queue identity is immutable' using errcode = '23514';
  end if;
  if new.version is distinct from old.version + 1 then
    raise exception 'EYRA queue version must advance exactly once' using errcode = '23514';
  end if;
  if not (
    (old.status = 'awaiting_approval' and new.status in ('queued','cancelled'))
    or (old.status = 'queued' and new.status in ('running','cancelled'))
    or (old.status = 'running' and new.status in ('completed','needs_review'))
  ) then
    raise exception 'EYRA queue transition is forbidden' using errcode = '23514';
  end if;
  if new.status = 'running' and new.lease_until_ms <= new.not_before_ms then
    raise exception 'EYRA queue lease must extend beyond due time' using errcode = '23514';
  end if;
  return new;
end;
$queue_guard$;
revoke all on function public.eyra_guard_queue_transition() from public,anon,authenticated,service_role;
grant execute on function public.eyra_guard_queue_transition() to service_role;
create trigger eyra_guard_queue_transition_before_write
before insert or update on public.eyra_queue_jobs
for each row execute function public.eyra_guard_queue_transition();
-- Trusted host still must authenticate, authorize each transition, enforce
-- actual time and lease ownership via CAS, and record results durably.
-- No worker registration, revocable grants, quotas or result delivery.
