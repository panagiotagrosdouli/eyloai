-- Shared documents: one owner, invited members with a role, comments and an
-- append-only history. Forward only; creates new objects and changes no rows.
-- Text is written only through save_shared_document(), which refuses a save
-- based on an older version, so two people can never silently overwrite each other.

create table public.shared_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 240),
  body text not null default '' check (length(body) <= 200000),
  -- Snapshot of cited papers, so every member sees the same reference list.
  reference_papers jsonb not null default '[]'::jsonb check (jsonb_typeof(reference_papers) = 'array' and octet_length(reference_papers::text) <= 500000),
  version integer not null default 1 check (version > 0),
  updated_by uuid references auth.users(id) on delete set null,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now()
);
create index shared_documents_owner_idx on public.shared_documents(user_id, updated_date desc);
create index shared_documents_updated_by_idx on public.shared_documents(updated_by);

create table public.shared_document_members (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.shared_documents(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'commenter' check (role in ('viewer','commenter','editor')),
  created_date timestamptz not null default now(),
  unique (document_id, user_id)
);
create index shared_document_members_user_idx on public.shared_document_members(user_id);

create table public.shared_document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.shared_documents(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  version integer not null check (version > 0),
  title text not null,
  body text not null,
  reference_papers jsonb not null default '[]'::jsonb,
  created_date timestamptz not null default now(),
  unique (document_id, version)
);
create index shared_document_versions_user_idx on public.shared_document_versions(user_id);

create table public.shared_document_comments (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.shared_documents(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  parent_id uuid references public.shared_document_comments(id) on delete cascade,
  quote text not null default '' check (length(quote) <= 500),
  body text not null check (length(btrim(body)) between 1 and 4000),
  resolved_date timestamptz,
  resolved_by uuid references auth.users(id) on delete set null,
  created_date timestamptz not null default now()
);
create index shared_document_comments_document_idx on public.shared_document_comments(document_id, created_date);
create index shared_document_comments_user_idx on public.shared_document_comments(user_id);
create index shared_document_comments_parent_idx on public.shared_document_comments(parent_id);
create index shared_document_comments_resolved_by_idx on public.shared_document_comments(resolved_by);

-- The caller's own role. SECURITY DEFINER avoids policies that read each other.
create function private.shared_document_role(p_document_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when auth.uid() is null or not private.eylo_account_active() then null
    when exists (select 1 from public.shared_documents d where d.id = p_document_id and d.user_id = auth.uid()) then 'owner'
    else (select m.role from public.shared_document_members m where m.document_id = p_document_id and m.user_id = auth.uid())
  end
$$;
revoke all on function private.shared_document_role(uuid) from public, anon;
grant execute on function private.shared_document_role(uuid) to authenticated;

alter table public.shared_documents enable row level security;
alter table public.shared_document_members enable row level security;
alter table public.shared_document_versions enable row level security;
alter table public.shared_document_comments enable row level security;

revoke all on public.shared_documents, public.shared_document_members, public.shared_document_versions, public.shared_document_comments from public, anon, authenticated;
grant select, delete on public.shared_documents to authenticated;
grant select, delete on public.shared_document_members to authenticated;
grant select on public.shared_document_versions to authenticated;
grant select, delete on public.shared_document_comments to authenticated;
grant all on public.shared_documents, public.shared_document_members, public.shared_document_versions, public.shared_document_comments to service_role;

create policy shared_documents_read on public.shared_documents for select to authenticated
  using (user_id = (select auth.uid()) or private.shared_document_role(id) is not null);
create policy shared_documents_delete on public.shared_documents for delete to authenticated using (user_id = (select auth.uid()));
create policy shared_members_read on public.shared_document_members for select to authenticated using (private.shared_document_role(document_id) is not null);
-- The owner removes anyone; a member may leave.
create policy shared_members_delete on public.shared_document_members for delete to authenticated
  using (user_id = (select auth.uid()) or private.shared_document_role(document_id) = 'owner');
create policy shared_versions_read on public.shared_document_versions for select to authenticated using (private.shared_document_role(document_id) is not null);
create policy shared_comments_read on public.shared_document_comments for select to authenticated using (private.shared_document_role(document_id) is not null);
create policy shared_comments_delete on public.shared_document_comments for delete to authenticated
  using (private.shared_document_role(document_id) is not null and (user_id = (select auth.uid()) or private.shared_document_role(document_id) = 'owner'));

do $$ declare t text; begin
  foreach t in array array['shared_documents','shared_document_members','shared_document_versions','shared_document_comments'] loop
    execute format('create policy account_deletion_lock on public.%I as restrictive for all to authenticated
      using ((select private.eylo_account_active())) with check ((select private.eylo_account_active()))', t);
  end loop;
end $$;

create function public.create_shared_document(p_title text, p_body text, p_references jsonb default '[]'::jsonb)
returns public.shared_documents language plpgsql security definer set search_path = '' as $$
declare saved public.shared_documents%rowtype;
begin
  if auth.uid() is null or not private.eylo_account_active() then raise exception 'Account unavailable' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('shared_documents:' || auth.uid()::text, 0));
  if (select count(*) from public.shared_documents where user_id = auth.uid()) >= 500 then
    raise exception 'Shared document limit reached' using errcode = '54000';
  end if;
  insert into public.shared_documents(user_id, title, body, reference_papers, updated_by)
    values (auth.uid(), btrim(p_title), coalesce(p_body, ''), coalesce(p_references, '[]'::jsonb), auth.uid()) returning * into saved;
  insert into public.shared_document_versions(document_id, user_id, version, title, body, reference_papers)
    values (saved.id, auth.uid(), 1, saved.title, saved.body, saved.reference_papers);
  return saved;
end $$;

-- Returns the saved row. A stale base raises 40001 and changes nothing.
create function public.save_shared_document(p_document_id uuid, p_expected_version integer, p_title text, p_body text, p_references jsonb default '[]'::jsonb)
returns public.shared_documents language plpgsql security definer set search_path = '' as $$
declare current_row public.shared_documents%rowtype; latest public.shared_document_versions%rowtype;
begin
  select * into current_row from public.shared_documents where id = p_document_id for update;
  -- Checked after the lock, so access removed a moment ago is already gone.
  if not found or coalesce(private.shared_document_role(p_document_id), '') not in ('owner','editor') then
    raise exception 'Document was not found or cannot be edited' using errcode = '42501';
  end if;
  if p_expected_version is distinct from current_row.version then
    raise exception 'The document changed since it was opened' using errcode = '40001';
  end if;
  if btrim(p_title) = current_row.title and p_body = current_row.body and coalesce(p_references, '[]'::jsonb) = current_row.reference_papers then return current_row; end if;
  update public.shared_documents set title = btrim(p_title), body = p_body, reference_papers = coalesce(p_references, '[]'::jsonb),
    version = version + 1, updated_by = auth.uid(), updated_date = now() where id = p_document_id returning * into current_row;
  -- Typing saves every few seconds. Within five minutes, one person's saves
  -- share a history entry; another author always starts a new one.
  select * into latest from public.shared_document_versions where document_id = p_document_id order by version desc limit 1;
  if latest.version > 1 and latest.user_id = auth.uid() and latest.created_date > now() - interval '5 minutes' then
    update public.shared_document_versions set version = current_row.version, title = current_row.title, body = current_row.body, reference_papers = current_row.reference_papers where id = latest.id;
  else
    insert into public.shared_document_versions(document_id, user_id, version, title, body, reference_papers)
      values (p_document_id, auth.uid(), current_row.version, current_row.title, current_row.body, current_row.reference_papers);
  end if;
  return current_row;
end $$;

-- Only people who already accepted a connection with the owner can be added.
create function public.share_document(p_document_id uuid, p_user_id uuid, p_role text)
returns public.shared_document_members language plpgsql security definer set search_path = '' as $$
declare saved public.shared_document_members%rowtype;
begin
  if coalesce(private.shared_document_role(p_document_id), '') <> 'owner' then raise exception 'Only the owner can share this document' using errcode = '42501'; end if;
  if p_role is null or p_role not in ('viewer','commenter','editor') or p_user_id is null or p_user_id = auth.uid() then raise exception 'Invalid sharing request' using errcode = '22023'; end if;
  if not exists (select 1 from public.eylo_connections c where c.status = 'accepted'
    and ((c.user_id = auth.uid() and c.recipient_id = p_user_id) or (c.recipient_id = auth.uid() and c.user_id = p_user_id))) then
    raise exception 'An accepted connection is required' using errcode = '42501';
  end if;
  perform 1 from public.shared_documents where id = p_document_id for update;
  if (select count(*) from public.shared_document_members where document_id = p_document_id and user_id <> p_user_id) >= 50 then
    raise exception 'A document can have 50 members' using errcode = '54000';
  end if;
  insert into public.shared_document_members(document_id, user_id, role) values (p_document_id, p_user_id, p_role)
    on conflict (document_id, user_id) do update set role = excluded.role returning * into saved;
  return saved;
end $$;

create function public.add_shared_document_comment(p_document_id uuid, p_body text, p_quote text default '', p_parent_id uuid default null)
returns public.shared_document_comments language plpgsql security definer set search_path = '' as $$
declare saved public.shared_document_comments%rowtype;
begin
  if coalesce(private.shared_document_role(p_document_id), '') not in ('owner','editor','commenter') then raise exception 'You cannot comment on this document' using errcode = '42501'; end if;
  if p_parent_id is not null and not exists (select 1 from public.shared_document_comments c where c.id = p_parent_id and c.document_id = p_document_id and c.parent_id is null) then
    raise exception 'The comment thread was not found' using errcode = '22023';
  end if;
  if (select count(*) from public.shared_document_comments where document_id = p_document_id) >= 5000 then raise exception 'Comment limit reached' using errcode = '54000'; end if;
  insert into public.shared_document_comments(document_id, user_id, parent_id, quote, body)
    values (p_document_id, auth.uid(), p_parent_id, case when p_parent_id is null then left(coalesce(p_quote, ''), 500) else '' end, btrim(p_body)) returning * into saved;
  return saved;
end $$;

-- Editors, the owner and the person who wrote a comment can close or reopen it.
create function public.resolve_shared_document_comment(p_comment_id uuid, p_resolved boolean)
returns public.shared_document_comments language plpgsql security definer set search_path = '' as $$
declare saved public.shared_document_comments%rowtype; caller_role text;
begin
  select * into saved from public.shared_document_comments where id = p_comment_id and parent_id is null for update;
  caller_role := private.shared_document_role(saved.document_id);
  if saved.id is null or caller_role is null or not (caller_role in ('owner','editor') or (caller_role = 'commenter' and saved.user_id = auth.uid())) then
    raise exception 'The comment was not found or cannot be changed' using errcode = '42501';
  end if;
  update public.shared_document_comments set resolved_date = case when p_resolved then now() end, resolved_by = case when p_resolved then auth.uid() end
    where id = p_comment_id returning * into saved;
  return saved;
end $$;

do $$ declare f text; begin
  foreach f in array array['create_shared_document(text,text,jsonb)','save_shared_document(uuid,integer,text,text,jsonb)','share_document(uuid,uuid,text)',
    'add_shared_document_comment(uuid,text,text,uuid)','resolve_shared_document_comment(uuid,boolean)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;

-- Live updates. Row level security decides who receives each change.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.shared_documents, public.shared_document_comments;
  end if;
end $$;
