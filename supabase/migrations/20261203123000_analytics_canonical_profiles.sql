-- Forward-only analytics compatibility. Historical migrations remain unchanged.
create table if not exists public.institution_memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  institution_id text not null,
  institution_name text not null,
  role text not null default 'member' check (role in ('member', 'admin', 'owner')),
  status text not null default 'active' check (status in ('active', 'suspended')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (institution_id, user_id)
);

create index if not exists institution_memberships_user_idx
  on public.institution_memberships (user_id, status);
create index if not exists institution_memberships_institution_idx
  on public.institution_memberships (institution_id, status);

alter table public.institution_memberships enable row level security;
revoke all on public.institution_memberships from public, anon, authenticated;
grant select, insert, update, delete on public.institution_memberships to service_role;


-- Keep elevated aggregation logic outside the Data API schema. The exposed RPC
-- is security-invoker and can only delegate to this fixed, argument-free helper.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.get_workspace_analytics_internal()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  requester uuid := auth.uid();
  selected_membership public.institution_memberships%rowtype;
  member_ids uuid[];
  member_count integer := 1;
  workspace_scope text := 'personal';
  workspace_id text;
  workspace_name text;
  usage_count integer := 0;
  counts jsonb;
begin
  if requester is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  select *
    into selected_membership
    from public.institution_memberships
   where user_id = requester
     and status = 'active'
     and role in ('admin', 'owner')
   order by created_at asc, id asc
   limit 1;

  if found then
    workspace_scope := 'institution';
    workspace_id := selected_membership.institution_id;
    workspace_name := selected_membership.institution_name;
    select coalesce(array_agg(user_id), array[requester]::uuid[]), count(*)::integer
      into member_ids, member_count
      from public.institution_memberships
     where institution_id = selected_membership.institution_id
       and status = 'active';
  else
    member_ids := array[requester]::uuid[];
    workspace_id := requester::text;
    select coalesce(nullif(profile.data ->> 'organization', ''), nullif(profile.data ->> 'full_name', ''), 'My workspace')
      into workspace_name
      from public.profiles as profile
     where profile.user_id = requester
     limit 1;
    workspace_name := coalesce(workspace_name, 'My workspace');
  end if;

  select jsonb_build_object(
    'projects', (select count(*) from public.projects where user_id = any(member_ids)),
    'saved_papers', (select count(*) from public.saved_papers where user_id = any(member_ids)),
    'saved_researchers', (select count(*) from public.saved_researchers where user_id = any(member_ids)),
    'saved_opportunities', (select count(*) from public.saved_opportunities where user_id = any(member_ids)),
    'meetings', (select count(*) from public.meetings where user_id = any(member_ids)),
    'watchlists', (select count(*) from public.watchlists where user_id = any(member_ids))
  ) into counts;

  if to_regclass('public.eyra_usage_actions') is not null then
    execute 'select count(*)::integer from public.eyra_usage_actions where user_id = any($1) and usage_month = $2'
      into usage_count
      using member_ids, to_char(timezone('utc', now()), 'YYYY-MM');
  end if;

  return jsonb_build_object(
    'scope', workspace_scope,
    'institution_id', workspace_id,
    'institution_name', workspace_name,
    'members', member_count,
    'ai_actions_this_month', usage_count,
    'counts', counts,
    'generated_at', timezone('utc', now())
  );
end;
$$;

revoke all on function private.get_workspace_analytics_internal() from public, anon;
grant execute on function private.get_workspace_analytics_internal() to authenticated;

create or replace function public.get_workspace_analytics()
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.get_workspace_analytics_internal();
$$;

revoke all on function public.get_workspace_analytics() from public, anon;
grant execute on function public.get_workspace_analytics() to authenticated;

grant select, insert, update, delete on public.watchlists, public.monitoring_discoveries, public.notifications to service_role;
