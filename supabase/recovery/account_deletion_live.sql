-- Completes account deletion on the hosted database, which received only part of
-- 20261114063216 and none of the three Auth cascade migrations. Repeatable. It adds
-- policies, service-only functions, one Storage trigger and narrow Auth grants.
-- It deletes no rows. Bodies are copied from the migrations; a test compares them.
begin;
set local lock_timeout = '5s';
do $$
begin
  if to_regclass('private.account_deletion_jobs') is null or to_regprocedure('private.eylo_account_active()') is null then
    raise exception 'Account deletion prerequisites are missing';
  end if;
  if exists (select 1 from pg_constraint where conrelid = 'public.eylo_peer_submissions'::regclass
      and contype = 'f' and confrelid = 'auth.users'::regclass and confdeltype = 'c'
      and conkey = array[(select attnum from pg_attribute where attrelid = 'public.eylo_peer_submissions'::regclass and attname = 'reviewer_id')]) then
    raise exception 'Deleting a reviewer would delete another author''s manuscript';
  end if;
end $$;
do $$declare t text;begin foreach t in array array['profiles','projects','ideas','meetings','saved_papers','saved_researchers','saved_opportunities','search_history','watchlists','monitoring_discoveries','notifications','notes','note_versions','life_tasks','life_goals','calendar_events','study_flashcard_decks','activity_events','time_entries','quizzes','quiz_questions','quiz_attempts','learning_courses','learning_lessons','learning_enrollments','learning_lesson_progress','eylo_files','eylo_file_versions','eyra_conversations','eyra_messages','grant_applications','eylo_directory','eylo_teams','eylo_team_invites','eylo_team_members','eylo_connections','eylo_community_posts','eylo_peer_submissions','eylo_peer_reviews','eylo_feedback','eylo_api_tokens','billing_entitlements','eyra_usage_actions'] loop
 if not exists(select 1 from pg_policies where schemaname='public' and tablename=t and policyname='account_deletion_lock') then
  execute format('create policy account_deletion_lock on public.%I as restrictive for all to authenticated using((select private.eylo_account_active())) with check((select private.eylo_account_active()))',t);
 end if;
end loop;
if not exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='account_deletion_lock') then
 create policy account_deletion_lock on storage.objects as restrictive for all to authenticated using((select private.eylo_account_active())) with check((select private.eylo_account_active()));
end if;
end$$;
create or replace function public.start_account_deletion(p_user_id uuid,p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare job private.account_deletion_jobs;bill public.billing_entitlements;begin
 perform 1 from auth.users where id=p_user_id for update;
 if not found then raise exception 'Account unavailable' using errcode='42501';end if;
 select * into bill from public.billing_entitlements where user_id=p_user_id for update;
 if bill.stripe_customer_id is not null or bill.stripe_subscription_id is not null or bill.plan<>'free' then raise exception 'BILLING_REVIEW_REQUIRED';end if;
 insert into private.account_deletion_jobs(id,user_id) values(p_id,p_user_id) on conflict(user_id) do nothing;
 select * into job from private.account_deletion_jobs where user_id=p_user_id;
 if job.id is null then raise exception 'Deletion identity conflict';end if;
 delete from auth.sessions where user_id=p_user_id;
 return jsonb_build_object('id',job.id,'phase',job.phase);
end$$;
create or replace function public.claim_account_deletion(p_id uuid,p_lease uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare job private.account_deletion_jobs;begin
 update private.account_deletion_jobs set lease_token=p_lease,lease_until=now()+interval '60 seconds',updated_at=now()
 where id=p_id and phase<>'complete' and(lease_until is null or lease_until<now()) returning * into job;
 if job.id is null then
  select * into job from private.account_deletion_jobs where id=p_id and phase='complete';
  if job.id is null then return null;end if;
 end if;
 return jsonb_build_object('id',job.id,'user_id',job.user_id,'phase',job.phase,'objects_removed',job.objects_removed);
end$$;
create or replace function private.deletion_owns_object(o storage.objects,target uuid) returns boolean language sql immutable set search_path='' as $$
 select coalesce(nullif(to_jsonb(o)->>'owner_id',''),nullif(to_jsonb(o)->>'owner',''),'')=target::text
 or(o.bucket_id='eylo-files' and split_part(o.name,'/',1)=target::text
 and coalesce(nullif(to_jsonb(o)->>'owner_id',''),nullif(to_jsonb(o)->>'owner',''),'') in('',target::text))
$$;
revoke all on function private.deletion_owns_object(storage.objects,uuid) from public,anon,authenticated;
create or replace function public.account_deletion_storage_batch(p_id uuid,p_lease uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare target uuid;items jsonb;begin
 select user_id into target from private.account_deletion_jobs where id=p_id and lease_token=p_lease and lease_until>now() and phase<>'complete';
 if target is null then raise exception 'Deletion lease unavailable' using errcode='42501';end if;
 select coalesce(jsonb_agg(jsonb_build_object('bucket',bucket_id,'path',name)),'[]'::jsonb) into items from
 (select o.bucket_id,o.name from storage.objects o where private.deletion_owns_object(o,target) order by bucket_id,name limit 100) rows;
 return items;
end$$;
create or replace function public.progress_account_deletion(p_id uuid,p_lease uuid,p_removed integer,p_phase text) returns void language plpgsql security definer set search_path='' as $$
declare target uuid;begin
 if p_removed not between 0 and 100 or p_phase not in('storage','auth') then raise exception 'Invalid deletion progress';end if;
 select user_id into target from private.account_deletion_jobs where id=p_id and lease_token=p_lease and lease_until>now() and phase<>'complete' for update;
 if target is null then raise exception 'Deletion lease unavailable' using errcode='42501';end if;
 if p_phase='auth' and exists(select 1 from storage.objects o where private.deletion_owns_object(o,target)) then raise exception 'Storage deletion incomplete';end if;
 update private.account_deletion_jobs set phase=p_phase,objects_removed=objects_removed+p_removed,updated_at=now() where id=p_id;
end$$;
create or replace function public.finish_account_deletion(p_id uuid,p_lease uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare target uuid;t text;remaining bigint;begin
 select user_id into target from private.account_deletion_jobs where id=p_id and lease_token=p_lease and lease_until>now() and phase='auth' for update;
 if target is null then raise exception 'Deletion lease unavailable' using errcode='42501';end if;
 if exists(select 1 from auth.users where id=target) or exists(select 1 from auth.sessions where user_id=target)
 or exists(select 1 from storage.objects o where private.deletion_owns_object(o,target)) then raise exception 'Account deletion incomplete';end if;
 foreach t in array array['profiles','projects','ideas','meetings','saved_papers','saved_researchers','saved_opportunities','search_history','watchlists','monitoring_discoveries','notifications','notes','note_versions','life_tasks','life_goals','calendar_events','study_flashcard_decks','activity_events','time_entries','quizzes','quiz_questions','quiz_attempts','learning_courses','learning_lessons','learning_enrollments','learning_lesson_progress','eylo_files','eylo_file_versions','eyra_conversations','eyra_messages','grant_applications','eylo_directory','eylo_teams','eylo_team_invites','eylo_team_members','eylo_connections','eylo_community_posts','eylo_peer_submissions','eylo_peer_reviews','eylo_feedback','eylo_api_tokens','billing_entitlements','eyra_usage_actions'] loop
  execute format('select count(*) from public.%I where user_id=$1',t) using target into remaining;
  if remaining<>0 then raise exception 'Workspace deletion incomplete';end if;
 end loop;
 update private.account_deletion_jobs set user_id=null,phase='complete',lease_token=null,lease_until=null,updated_at=now() where id=p_id;
 return jsonb_build_object('id',p_id,'phase','complete');
end$$;
create or replace function public.release_account_deletion(p_id uuid,p_lease uuid) returns void language sql security definer set search_path='' as $$
 update private.account_deletion_jobs set lease_token=null,lease_until=null,updated_at=now() where id=p_id and lease_token=p_lease
$$;
-- Service worker can recover interrupted jobs without the user's revoked session.
create or replace function public.pending_account_deletion() returns uuid language sql stable security definer set search_path='' as $$
 select id from private.account_deletion_jobs where phase<>'complete' and(lease_until is null or lease_until<now()) order by created_at limit 1
$$;
revoke all on function public.start_account_deletion(uuid,uuid),public.claim_account_deletion(uuid,uuid),public.account_deletion_storage_batch(uuid,uuid),public.progress_account_deletion(uuid,uuid,integer,text),public.finish_account_deletion(uuid,uuid),public.release_account_deletion(uuid,uuid),public.pending_account_deletion() from public,anon,authenticated;
grant execute on function public.start_account_deletion(uuid,uuid),public.claim_account_deletion(uuid,uuid),public.account_deletion_storage_batch(uuid,uuid),public.progress_account_deletion(uuid,uuid,integer,text),public.finish_account_deletion(uuid,uuid),public.release_account_deletion(uuid,uuid),public.pending_account_deletion() to service_role;
-- A locked account's existing personal tokens must stop immediately as well.
create or replace function public.lookup_developer_token(p_token_hash text)
returns table(id uuid,user_id uuid,project_ids uuid[],expires_at timestamptz,revoked_at timestamptz)
language sql stable security definer set search_path='' as $$
 select t.id,t.user_id,t.project_ids,t.expires_at,t.revoked_at from public.eylo_api_tokens t join auth.users u on u.id=t.user_id
 where t.token_hash=p_token_hash and t.revoked_at is null and t.expires_at>now() and(u.banned_until is null or u.banned_until<=now())
 and not exists(select 1 from private.account_deletion_jobs j where j.user_id=t.user_id) limit 1
$$;

-- Serialize metadata writes with the deletion lock, including service/signed
-- uploads that bypass RLS. The volatile trigger rechecks after acquiring the
-- same Auth-row lock used by start_account_deletion. Hosted byte-level races
-- still require actual Storage acceptance; SQL tests cover metadata only.
create or replace function private.guard_account_storage_write() returns trigger language plpgsql volatile security definer set search_path='' as $$
declare target uuid;prefix_id uuid;owner_text text;begin
 if auth.uid() is not null and exists(select 1 from private.account_deletion_jobs where user_id=auth.uid()) then raise exception 'Account deletion in progress' using errcode='42501';end if;
 owner_text=coalesce(nullif(to_jsonb(new)->>'owner_id',''),nullif(to_jsonb(new)->>'owner',''),'');
 if owner_text ~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' then target=owner_text::uuid;end if;
 if new.bucket_id='eylo-files' and split_part(new.name,'/',1) ~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' then
  prefix_id=split_part(new.name,'/',1)::uuid;
  if target is not null and target<>prefix_id then raise exception 'Conflicting object owner' using errcode='42501';end if;
  target=prefix_id;
 end if;
 if target is null then return new;end if;
 perform 1 from auth.users where id=target for key share;
 if not found or exists(select 1 from private.account_deletion_jobs where user_id=target) then raise exception 'Account unavailable for Storage writes' using errcode='42501';end if;
 return new;
end$$;
revoke all on function private.guard_account_storage_write() from public,anon,authenticated,service_role;
drop trigger if exists account_storage_write_lock on storage.objects;
create trigger account_storage_write_lock before insert or update on storage.objects for each row execute function private.guard_account_storage_write();

-- From 20261128152000_auth_account_cascade_privileges.sql
-- Supabase Auth deletes auth.users through its supabase_auth_admin connection.
-- PostgreSQL executes cascading DELETE actions using that role, so explicitly
-- grant only DELETE on public/storage rows reachable through ON DELETE CASCADE from an
-- Auth user. This enables Auth's hard-delete endpoint without granting reads,
-- writes, schema ownership, or access to tables outside the user-data cascade.
do $$
declare
  target_table regclass;
  update_target record;
begin
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'supabase_auth_admin') then
    raise exception 'Supabase Auth database role is unavailable';
  end if;

  for target_table in
    with recursive cascade_tables(table_oid) as (
      select constraint_row.conrelid
      from pg_catalog.pg_constraint as constraint_row
      where constraint_row.contype = 'f'
        and constraint_row.confrelid = 'auth.users'::regclass
        and constraint_row.confdeltype = 'c'
        and constraint_row.connamespace in ('public'::regnamespace, 'storage'::regnamespace)
      union
      select child_constraint.conrelid
      from pg_catalog.pg_constraint as child_constraint
      join cascade_tables as parent_table on child_constraint.confrelid = parent_table.table_oid
      where child_constraint.contype = 'f'
        and child_constraint.confdeltype = 'c'
        and child_constraint.connamespace in ('public'::regnamespace, 'storage'::regnamespace)
    )
    select distinct table_oid::regclass
    from cascade_tables
    order by table_oid::regclass
  loop
    execute format('grant delete on table %s to supabase_auth_admin', target_table);
  end loop;

  -- Preserve unrelated rows when a user is referenced through SET NULL or
  -- SET DEFAULT. Grant
  -- column-level UPDATE only on those foreign-key columns, including set-null
  -- links from one cascaded user-owned table to another.
  for update_target in
    with recursive cascade_tables(table_oid) as (
      select constraint_row.conrelid
      from pg_catalog.pg_constraint as constraint_row
      where constraint_row.contype = 'f'
        and constraint_row.confrelid = 'auth.users'::regclass
        and constraint_row.confdeltype = 'c'
        and constraint_row.connamespace in ('public'::regnamespace, 'storage'::regnamespace)
      union
      select child_constraint.conrelid
      from pg_catalog.pg_constraint as child_constraint
      join cascade_tables as parent_table on child_constraint.confrelid = parent_table.table_oid
      where child_constraint.contype = 'f'
        and child_constraint.confdeltype = 'c'
        and child_constraint.connamespace in ('public'::regnamespace, 'storage'::regnamespace)
    )
    select foreign_key.conrelid::regclass as table_name,
      string_agg(format('%I', column_info.attname), ', ' order by key_column.ordinality) as columns
    from pg_catalog.pg_constraint as foreign_key
    join pg_catalog.unnest(foreign_key.conkey) with ordinality as key_column(attnum, ordinality) on true
    join pg_catalog.pg_attribute as column_info
      on column_info.attrelid = foreign_key.conrelid and column_info.attnum = key_column.attnum
    where foreign_key.contype = 'f'
      and foreign_key.confdeltype in ('n', 'd')
      and foreign_key.connamespace in ('public'::regnamespace, 'storage'::regnamespace)
      and (foreign_key.confrelid = 'auth.users'::regclass
        or foreign_key.confrelid in (select table_oid from cascade_tables))
    group by foreign_key.conrelid, foreign_key.oid
  loop
    execute format('grant update (%s) on table %s to supabase_auth_admin', update_target.columns, update_target.table_name);
  end loop;
end
$$;

-- From 20261128170000_auth_account_cascade_key_reads.sql
-- PostgreSQL's internal FK cascade checks read the referencing key columns
-- while deleting auth.users. DELETE alone is not enough for the role used by
-- Supabase Auth. Grant SELECT only on foreign-key columns in the same user
-- cascade graph; never grant table-wide reads of researcher content.
do $$
declare
  select_target record;
begin
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'supabase_auth_admin') then
    raise exception 'Supabase Auth database role is unavailable';
  end if;

  -- FK actions resolve relation names in application schemas. USAGE reveals
  -- no table contents and CREATE remains explicitly ungranted.
  execute 'grant usage on schema public, storage to supabase_auth_admin';

  for select_target in
    with recursive cascade_tables(table_oid) as (
      select constraint_row.conrelid
      from pg_catalog.pg_constraint as constraint_row
      where constraint_row.contype = 'f'
        and constraint_row.confrelid = 'auth.users'::regclass
        and constraint_row.connamespace in ('public'::regnamespace, 'storage'::regnamespace)
      union
      select child_constraint.conrelid
      from pg_catalog.pg_constraint as child_constraint
      join cascade_tables as parent_table on child_constraint.confrelid = parent_table.table_oid
      where child_constraint.contype = 'f'
        and child_constraint.confdeltype = 'c'
        and child_constraint.connamespace in ('public'::regnamespace, 'storage'::regnamespace)
    )
    select distinct foreign_key.conrelid::regclass as table_name,
      column_info.attname as column_name
    from pg_catalog.pg_constraint as foreign_key
    join pg_catalog.unnest(foreign_key.conkey) with ordinality as key_column(attnum, ordinality) on true
    join pg_catalog.pg_attribute as column_info
      on column_info.attrelid = foreign_key.conrelid and column_info.attnum = key_column.attnum
    where foreign_key.contype = 'f'
      and foreign_key.connamespace in ('public'::regnamespace, 'storage'::regnamespace)
      and (foreign_key.confrelid = 'auth.users'::regclass
        or foreign_key.confrelid in (select table_oid from cascade_tables))
  loop
    execute format('grant select (%I) on table %s to supabase_auth_admin', select_target.column_name, select_target.table_name);
  end loop;

  -- Supabase Storage versions differ in whether owner_id is backed by a
  -- declared FK. The Auth deletion and storage cleanup paths both need this
  -- one ownership key, so grant only that column when it exists.
  if to_regclass('storage.objects') is not null and exists (
    select 1
    from pg_catalog.pg_attribute as owner_column
    where owner_column.attrelid = 'storage.objects'::regclass
      and owner_column.attname = 'owner_id'
      and owner_column.attnum > 0
      and not owner_column.attisdropped
  ) then
    execute 'grant select (owner_id) on table storage.objects to supabase_auth_admin';
  end if;
end
$$;

-- From 20261128180000_auth_cascade_skip_project_unlink.sql
-- During Auth account deletion, the account's projects and project-linked
-- records are all removed through their own user_id cascades. Project unlink
-- triggers would otherwise UPDATE those child tables as supabase_auth_admin,
-- expanding its write privileges beyond the narrow cascade grants. Keep the
-- unlink behavior for ordinary project deletion and skip only the redundant
-- update during the Auth deletion transaction.
create or replace function private.unlink_deleted_project_notes()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user = 'supabase_auth_admin' then
    return old;
  end if;
  update public.notes n
  set data = (n.data - 'project_title') || jsonb_build_object('project_id', null)
  where n.user_id = old.user_id
    and n.data ->> 'project_id' = old.id::text;
  return old;
end;
$$;

create or replace function private.unlink_deleted_project_life_tasks()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user = 'supabase_auth_admin' then
    return old;
  end if;
  update public.life_tasks t
  set data = (t.data - 'project_title') || jsonb_build_object('project_id', null)
  where t.user_id = old.user_id
    and t.data ->> 'project_id' = old.id::text;
  return old;
end;
$$;

create or replace function private.unlink_deleted_project_life_goals()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user = 'supabase_auth_admin' then
    return old;
  end if;
  update public.life_goals g
  set data = (g.data - 'project_title') || jsonb_build_object('project_id', null)
  where g.user_id = old.user_id
    and g.data ->> 'project_id' = old.id::text;
  return old;
end;
$$;

create or replace function private.unlink_deleted_project_flashcard_decks()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user = 'supabase_auth_admin' then
    return old;
  end if;
  update public.study_flashcard_decks d
  set data = (d.data - 'project_title') || jsonb_build_object('project_id', null)
  where d.user_id = old.user_id
    and d.data ->> 'project_id' = old.id::text;
  return old;
end;
$$;
commit;
