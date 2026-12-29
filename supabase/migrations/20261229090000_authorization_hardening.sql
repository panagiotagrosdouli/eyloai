-- Authorization hardening found by two-account probes. Forward only; no rows are deleted.

-- Role changes and removal are owner-only (members may still leave). Removal also
-- cancels that member's outstanding invites so they cannot rejoin with one.
create or replace function public.set_eylo_team_member_role(p_team_id uuid, p_member_user_id uuid, p_role text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare member public.eylo_team_members%rowtype;
begin
  if auth.uid() is null or p_role is null or p_role not in ('member','admin') then
    raise exception 'Invalid team role request' using errcode = '42501';
  end if;
  if not exists (select 1 from public.eylo_teams t where t.id = p_team_id and t.user_id = auth.uid()) then
    raise exception 'Team owner access is required' using errcode = '42501';
  end if;
  update public.eylo_team_members set role = p_role
   where team_id = p_team_id and user_id = p_member_user_id returning * into member;
  if not found then raise exception 'Team member was not found' using errcode = 'P0002'; end if;
  return to_jsonb(member);
end $$;

create or replace function public.remove_eylo_team_member(p_team_id uuid, p_member_user_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare removed_id uuid;
begin
  if auth.uid() is null or p_team_id is null or p_member_user_id is null then
    raise exception 'Invalid team membership request' using errcode = '42501';
  end if;
  if auth.uid() <> p_member_user_id
     and not exists (select 1 from public.eylo_teams t where t.id = p_team_id and t.user_id = auth.uid()) then
    raise exception 'Team owner access is required' using errcode = '42501';
  end if;
  -- Invites first: same lock order as accept_eylo_team_invite.
  update public.eylo_team_invites set status = 'cancelled'
   where team_id = p_team_id and recipient_id = p_member_user_id and status in ('pending','accepted');
  delete from public.eylo_team_members
   where team_id = p_team_id and user_id = p_member_user_id returning id into removed_id;
  return jsonb_build_object('removed', removed_id is not null, 'user_id', p_member_user_id, 'team_id', p_team_id);
end $$;

-- SECURITY DEFINER functions bypass the restrictive account_deletion_lock policy,
-- so banned or deletion-pending accounts are also stopped by a trigger. Service
-- work (no auth.uid()) is unaffected.
create or replace function private.require_active_account() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and not private.eylo_account_active() then
    raise exception 'Account unavailable' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
revoke all on function private.require_active_account() from public, anon, authenticated;

do $$ declare t text; begin
  foreach t in array array['eylo_team_members','eylo_team_invites','life_tasks','projects'] loop
    execute format('drop trigger if exists aa_require_active_account on public.%I', t);
    execute format('create trigger aa_require_active_account before insert or update or delete on public.%I
      for each row execute function private.require_active_account()', t);
  end loop;
end $$;

-- Tables added after the account lifecycle migration.
do $$ declare t text; begin
  foreach t in array array['research_runs','research_datasets','eyra_agent_runs','eyra_agent_actions','meeting_participants'] loop
    execute format('drop policy if exists account_deletion_lock on public.%I', t);
    execute format('create policy account_deletion_lock on public.%I as restrictive for all to authenticated
      using ((select private.eylo_account_active())) with check ((select private.eylo_account_active()))', t);
  end loop;
end $$;

-- A version row may only point inside the owner's own file folder. NOT VALID
-- leaves existing rows for the database owner to inspect before validating.
alter table public.eylo_file_versions drop constraint if exists eylo_file_versions_path_owner;
alter table public.eylo_file_versions add constraint eylo_file_versions_path_owner
  check (starts_with(storage_path, user_id::text || '/' || file_id::text || '/')) not valid;

-- Row level security does not restrict TRUNCATE; anon needs no table access.
revoke all on all tables in schema public from anon;
revoke truncate, references, trigger on all tables in schema public from authenticated;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke truncate, references, trigger on tables from authenticated;
