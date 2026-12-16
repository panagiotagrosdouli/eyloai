-- PROMETHEUS review-only proposal. NOT a registered migration or hosted authorization.
-- Requires the reviewed eyra_agent_runs/actions schema. Apply only to disposable PG.
-- Cutover requires SEC review, quiescent writers and legacy approval invalidation.
begin;
lock table public.eyra_agent_runs, public.eyra_agent_actions in access exclusive mode;

-- Account-bound tombstone only: no prompt, digest, arguments or result content.
-- Retention and account cascade require independent privacy approval.
create table public.eyra_run_request_reservations (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  primary key(user_id,request_id)
);
alter table public.eyra_run_request_reservations enable row level security;
revoke all on public.eyra_run_request_reservations from public,anon,authenticated,service_role;
grant select,insert on public.eyra_run_request_reservations to service_role;
-- Follow the existing forward-only Auth cascade privilege contract: the new
-- FK is created after the canonical grant passes. Never grant table-wide
-- SELECT or access to request_id to the Auth middleware role.
revoke all on public.eyra_run_request_reservations from supabase_auth_admin;
grant delete, select (user_id) on public.eyra_run_request_reservations to supabase_auth_admin;
insert into public.eyra_run_request_reservations(user_id,request_id)
select user_id,request_id from public.eyra_agent_runs;

create function public.eyra_claim_run_request() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.eyra_run_request_reservations(user_id,request_id)
  values(new.user_id,new.request_id) on conflict(user_id,request_id) do nothing;
  if not found then return null; end if;
  return new;
end;
$$;
revoke all on function public.eyra_claim_run_request() from public,anon,authenticated,service_role;
grant execute on function public.eyra_claim_run_request() to service_role;
create trigger eyra_claim_run_request_before_insert before insert on public.eyra_agent_runs
for each row execute function public.eyra_claim_run_request();

create function public.eyra_preserve_run_identity() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.id is distinct from old.id or new.user_id is distinct from old.user_id
     or new.request_id is distinct from old.request_id or new.request_hash is distinct from old.request_hash then
    raise exception 'EYRA run identity is immutable' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.eyra_preserve_run_identity() from public,anon,authenticated,service_role;
grant execute on function public.eyra_preserve_run_identity() to service_role;
create trigger eyra_preserve_run_identity_before_update before update on public.eyra_agent_runs
for each row execute function public.eyra_preserve_run_identity();

-- Serialize new reservations with cancellation/finalization on the parent row.
-- Retain existing foreign key failure semantics; a stopped run returns no row.
-- This does not cancel an already in-flight external side effect.
create function public.eyra_guard_action_reservation() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare parent_status text;
begin
  select r.status into parent_status from public.eyra_agent_runs r
  where r.id=new.run_id and r.user_id=new.user_id for update;
  if not found then
    raise exception 'EYRA action parent unavailable' using errcode = '23503';
  end if;
  if parent_status is distinct from 'running' then return null; end if;
  if new.status is distinct from 'started' then
    raise exception 'EYRA action must begin as started' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.eyra_guard_action_reservation() from public,anon,authenticated,service_role;
grant execute on function public.eyra_guard_action_reservation() to service_role;
create trigger eyra_guard_action_reservation_before_insert before insert on public.eyra_agent_actions
for each row execute function public.eyra_guard_action_reservation();

create function public.eyra_preserve_action_identity() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.id is distinct from old.id or new.run_id is distinct from old.run_id
     or new.user_id is distinct from old.user_id or new.call_id is distinct from old.call_id
     or new.tool_name is distinct from old.tool_name or new.arguments_hash is distinct from old.arguments_hash then
    raise exception 'EYRA action identity is immutable' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.eyra_preserve_action_identity() from public,anon,authenticated,service_role;
grant execute on function public.eyra_preserve_action_identity() to service_role;
create trigger eyra_preserve_action_identity_before_update before update on public.eyra_agent_actions
for each row execute function public.eyra_preserve_action_identity();
commit;
