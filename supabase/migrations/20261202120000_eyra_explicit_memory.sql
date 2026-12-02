-- Explicit, user-authored EYRA memory. Local disposable replay only until a
-- separate staging review; no automatic extraction or model-generated facts.
create table public.eyra_memory_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  long_term_memory_enabled boolean not null default false,
  consented_at timestamptz,
  updated_date timestamptz not null default now()
);

create table public.eyra_memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (category in ('preference','interest','goal','project_context','other')),
  content text not null check (char_length(trim(content)) between 1 and 2000),
  provenance text not null default 'user_asserted' check (provenance = 'user_asserted'),
  search_document tsvector generated always as
    (to_tsvector('english', category || ' ' || content)
      || to_tsvector('simple', category || ' ' || content)) stored,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '90 days'),
  unique (id, user_id)
);

create index eyra_memories_owner_recent_idx
  on public.eyra_memories (user_id, updated_date desc, id desc);
create index eyra_memories_search_idx on public.eyra_memories using gin (search_document);

create function private.require_eyra_memory_consent()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare enabled boolean;
begin
  if auth.uid() is null or new.user_id is distinct from auth.uid() then
    raise exception 'Memory owner mismatch' using errcode = '42501';
  end if;
  select p.long_term_memory_enabled into enabled
    from public.eyra_memory_preferences p where p.user_id = auth.uid() for share;
  if not coalesce(enabled, false) then
    raise exception 'Enable long-term memory before saving' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.require_eyra_memory_consent() from public, anon, authenticated;
create trigger eyra_memory_consent_guard before insert on public.eyra_memories
  for each row execute function private.require_eyra_memory_consent();
create trigger eyra_memories_updated_date before update on public.eyra_memories
  for each row execute function public.set_updated_date();
create trigger eyra_memory_preferences_updated_date before update on public.eyra_memory_preferences
  for each row execute function public.set_updated_date();

-- Preserve the existing account-deletion lock until both new owner keys cascade.
grant delete on public.eyra_memory_preferences, public.eyra_memories to supabase_auth_admin;
grant select (user_id) on public.eyra_memory_preferences, public.eyra_memories to supabase_auth_admin;
create policy account_deletion_lock on public.eyra_memory_preferences as restrictive
  for all to authenticated using ((select private.eylo_account_active()))
  with check ((select private.eylo_account_active()));
create policy account_deletion_lock on public.eyra_memories as restrictive
  for all to authenticated using ((select private.eylo_account_active()))
  with check ((select private.eylo_account_active()));
create function private.verify_eyra_memory_account_deletion()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if old.user_id is not null and new.phase = 'complete'
    and (exists (select 1 from public.eyra_memories m where m.user_id = old.user_id)
      or exists (select 1 from public.eyra_memory_preferences p where p.user_id = old.user_id)) then
    raise exception 'EYRA memory deletion incomplete';
  end if;
  return new;
end;
$$;
revoke all on function private.verify_eyra_memory_account_deletion() from public, anon, authenticated;
create trigger verify_eyra_memory_account_deletion before update on private.account_deletion_jobs
  for each row execute function private.verify_eyra_memory_account_deletion();

alter table public.eyra_memory_preferences enable row level security;
alter table public.eyra_memories enable row level security;

create policy eyra_memory_preferences_owner_read on public.eyra_memory_preferences
  for select to authenticated using ((select auth.uid()) = user_id);
create policy eyra_memory_preferences_owner_insert on public.eyra_memory_preferences
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy eyra_memory_preferences_owner_update on public.eyra_memory_preferences
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy eyra_memories_owner_read on public.eyra_memories
  for select to authenticated using ((select auth.uid()) = user_id);
create policy eyra_memories_owner_insert_with_consent on public.eyra_memories
  for insert to authenticated with check ((select auth.uid()) = user_id and exists (
    select 1 from public.eyra_memory_preferences p
    where p.user_id = (select auth.uid()) and p.long_term_memory_enabled
  ));
create policy eyra_memories_owner_update on public.eyra_memories
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy eyra_memories_owner_delete on public.eyra_memories
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.eyra_memory_preferences, public.eyra_memories from public, anon, authenticated, service_role;
grant select on public.eyra_memory_preferences to authenticated;
grant select, delete on public.eyra_memories to authenticated;
grant insert (user_id, long_term_memory_enabled, consented_at) on public.eyra_memory_preferences to authenticated;
grant update (long_term_memory_enabled, consented_at) on public.eyra_memory_preferences to authenticated;
grant insert (user_id, category, content) on public.eyra_memories to authenticated;
grant update (category, content) on public.eyra_memories to authenticated;

create function public.set_eyra_memory_consent(p_enabled boolean)
returns public.eyra_memory_preferences
language plpgsql security invoker set search_path = '' as $$
declare saved public.eyra_memory_preferences;
begin
  if auth.uid() is null or p_enabled is null then
    raise exception 'Authenticated consent is required' using errcode = '42501';
  end if;
  insert into public.eyra_memory_preferences(user_id, long_term_memory_enabled, consented_at)
  values (auth.uid(), p_enabled, case when p_enabled then now() else null end)
  on conflict (user_id) do update set
    long_term_memory_enabled = excluded.long_term_memory_enabled,
    consented_at = excluded.consented_at
  returning * into saved;
  return saved;
end;
$$;
revoke all on function public.set_eyra_memory_consent(boolean) from public, anon;
grant execute on function public.set_eyra_memory_consent(boolean) to authenticated;

create function public.search_eyra_memory(p_query text, p_limit integer default 5)
returns table(id uuid, category text, content text, provenance text, created_date timestamptz, expires_at timestamptz, relevance real)
language plpgsql stable security invoker set search_path = '' as $$
declare terms tsquery;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_query is null or char_length(trim(p_query)) not between 2 and 200
     or p_limit is null or p_limit not between 1 and 5 then
    raise exception 'Invalid memory search request' using errcode = '22023';
  end if;
  if not exists (select 1 from public.eyra_memory_preferences p
    where p.user_id = (select auth.uid()) and p.long_term_memory_enabled) then
    return;
  end if;
  -- The English branch stems inflections ("prefer" / "preferences"); the
  -- simple branch keeps Greek and other non-English tokens searchable.
  terms := websearch_to_tsquery('simple', p_query)
    || websearch_to_tsquery('english', p_query);
  return query
    select m.id, m.category, m.content, m.provenance, m.created_date, m.expires_at,
      ts_rank(m.search_document, terms)::real
    from public.eyra_memories m
    where m.user_id = (select auth.uid()) and m.expires_at > now()
      and m.search_document @@ terms
    order by ts_rank(m.search_document, terms) desc, m.updated_date desc, m.id
    limit p_limit;
end;
$$;
revoke all on function public.search_eyra_memory(text, integer) from public, anon;
grant execute on function public.search_eyra_memory(text, integer) to authenticated;

comment on table public.eyra_memories is
  'User-authored, consent-gated memory. Provenance is an assertion by the account owner and is not scientific evidence.';
comment on column public.eyra_memories.expires_at is
  'Defaults to a 90-day retention window; expired rows are excluded from retrieval and remain owner-visible for deletion.';
