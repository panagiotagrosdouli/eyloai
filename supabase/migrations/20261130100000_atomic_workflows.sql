-- Atomic client workflows. These RPCs enforce caller ownership and commit all
-- related state changes in one PostgreSQL transaction.

drop policy if exists invites_accept on public.eylo_team_invites;
drop policy if exists members_join on public.eylo_team_members;

create or replace function public.accept_eylo_team_invite(p_invite_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  invite public.eylo_team_invites%rowtype;
  member public.eylo_team_members%rowtype;
begin
  if caller is null then
    raise exception 'Authentication is required' using errcode = '42501';
  end if;

  select * into invite
  from public.eylo_team_invites
  where id = p_invite_id and recipient_id = caller
  for update;
  if not found then
    raise exception 'Invitation was not found' using errcode = 'P0002';
  end if;

  if invite.status = 'joined' then
    select * into member from public.eylo_team_members
    where team_id = invite.team_id and user_id = caller;
    if found then
      return jsonb_build_object('invite', to_jsonb(invite), 'member', to_jsonb(member));
    end if;
    raise exception 'Invitation was already consumed' using errcode = '23514';
  end if;
  if invite.status not in ('pending', 'accepted') or invite.created_date <= now() - interval '7 days' then
    raise exception 'Invitation is no longer available' using errcode = '23514';
  end if;
  if not (exists (select 1 from public.eylo_teams t where t.id = invite.team_id and t.user_id = invite.user_id)
      or exists (select 1 from public.eylo_team_members m where m.team_id = invite.team_id and m.user_id = invite.user_id and m.role = 'admin')) then
    raise exception 'Team invitation is no longer authorized' using errcode = '42501';
  end if;

  update public.eylo_team_invites set status = 'accepted'
  where id = invite.id and status = 'pending'
  returning * into invite;

  insert into public.eylo_team_members(team_id, user_id, role)
  values (invite.team_id, caller, 'member')
  on conflict (team_id, user_id) do nothing;

  select * into member from public.eylo_team_members
  where team_id = invite.team_id and user_id = caller;
  update public.eylo_team_invites set status = 'joined'
  where id = invite.id and status = 'accepted';
  select * into invite from public.eylo_team_invites where id = invite.id;

  return jsonb_build_object('invite', to_jsonb(invite), 'member', to_jsonb(member));
end;
$$;

revoke all on function public.accept_eylo_team_invite(uuid) from public, anon;
grant execute on function public.accept_eylo_team_invite(uuid) to authenticated;

create or replace function public.set_eylo_team_member_role(
  p_team_id uuid,
  p_member_user_id uuid,
  p_role text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  member public.eylo_team_members%rowtype;
begin
  if caller is null or p_role not in ('member', 'admin') then
    raise exception 'Invalid team role request' using errcode = '42501';
  end if;
  if not private.eylo_team_admin(p_team_id) then
    raise exception 'Team administrator access is required' using errcode = '42501';
  end if;

  update public.eylo_team_members
  set role = p_role
  where team_id = p_team_id and user_id = p_member_user_id
  returning * into member;
  if not found then
    raise exception 'Team member was not found' using errcode = 'P0002';
  end if;
  return to_jsonb(member);
end;
$$;

drop policy if exists members_role on public.eylo_team_members;
revoke update(role) on public.eylo_team_members from authenticated;
revoke all on function public.set_eylo_team_member_role(uuid, uuid, text) from public, anon;
grant execute on function public.set_eylo_team_member_role(uuid, uuid, text) to authenticated;

create or replace function public.remove_eylo_team_member(p_team_id uuid, p_member_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  removed_id uuid;
begin
  if caller is null or p_team_id is null or p_member_user_id is null then
    raise exception 'Invalid team membership request' using errcode = '42501';
  end if;
  if caller <> p_member_user_id and not private.eylo_team_admin(p_team_id) then
    raise exception 'Team administrator access is required' using errcode = '42501';
  end if;

  delete from public.eylo_team_members
  where team_id = p_team_id and user_id = p_member_user_id
  returning id into removed_id;

  return jsonb_build_object('removed', removed_id is not null, 'user_id', p_member_user_id, 'team_id', p_team_id);
end;
$$;

drop policy if exists members_remove on public.eylo_team_members;
revoke delete on public.eylo_team_members from authenticated;
revoke all on function public.remove_eylo_team_member(uuid, uuid) from public, anon;
grant execute on function public.remove_eylo_team_member(uuid, uuid) to authenticated;

create or replace function public.complete_recurring_life_task(
  p_task_id uuid,
  p_expected_updated_date timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  task public.life_tasks%rowtype;
  next_task public.life_tasks%rowtype;
  next_date date;
  parent_id uuid;
  recurrence text;
begin
  if caller is null then
    raise exception 'Authentication is required' using errcode = '42501';
  end if;

  select * into task from public.life_tasks
  where id = p_task_id and user_id = caller
  for update;
  if not found then
    raise exception 'Task was not found' using errcode = 'P0002';
  end if;

  if task.data ->> 'status' is distinct from 'done' then
    if p_expected_updated_date is not null and task.updated_date <> p_expected_updated_date then
      raise exception 'Task changed elsewhere; reload before completing it' using errcode = '40001';
    end if;
    update public.life_tasks set data = jsonb_set(data, '{status}', '"done"'::jsonb)
    where id = task.id and user_id = caller returning * into task;
  end if;

  recurrence := coalesce(task.data ->> 'recurrence', 'none');
  if recurrence not in ('daily', 'weekly', 'monthly') or nullif(task.data ->> 'due_date', '') is null then
    return jsonb_build_object('completed', to_jsonb(task), 'next', null);
  end if;

  parent_id := coalesce(nullif(task.data ->> 'recurrence_parent_id', '')::uuid, task.id);
  next_date := case recurrence
    when 'daily' then (task.data ->> 'due_date')::date + 1
    when 'weekly' then (task.data ->> 'due_date')::date + 7
    else ((task.data ->> 'due_date')::date + interval '1 month')::date
  end;

  select * into next_task from public.life_tasks
  where user_id = caller
    and data ->> 'recurrence_parent_id' = parent_id::text
    and data ->> 'recurrence_instance_date' = next_date::text
  for update;

  if not found then
    begin
      insert into public.life_tasks(user_id, data)
      values (
        caller,
        (task.data - 'status' - 'recurrence_parent_id' - 'recurrence_instance_date')
          || jsonb_build_object(
            'status', 'todo',
            'recurrence_parent_id', parent_id,
            'recurrence_instance_date', next_date,
            'due_date', next_date
          )
      )
      returning * into next_task;
    exception when unique_violation then
      select * into next_task from public.life_tasks
      where user_id = caller
        and data ->> 'recurrence_parent_id' = parent_id::text
        and data ->> 'recurrence_instance_date' = next_date::text;
    end;
  end if;

  return jsonb_build_object('completed', to_jsonb(task), 'next', to_jsonb(next_task));
end;
$$;

revoke all on function public.complete_recurring_life_task(uuid, timestamptz) from public, anon;
grant execute on function public.complete_recurring_life_task(uuid, timestamptz) to authenticated;
