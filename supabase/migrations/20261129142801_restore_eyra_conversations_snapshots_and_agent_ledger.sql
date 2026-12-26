-- Canonical SQL recorded in Supabase migration history for 20261129142801_restore_eyra_conversations_snapshots_and_agent_ledger.sql
-- This file preserves the applied remote version so preview branches can reconcile history safely.

-- EYRA durable conversation contract (proposal only; do not apply to production).
-- Conversation rows and messages are private, retained until an explicit owner
-- deletion or account cascade. No background TTL or silent expiry is enabled.
create table public.eyra_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'New conversation'
    check (char_length(title) between 1 and 180),
  version bigint not null default 1 check (version >= 1),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  unique (id, user_id)
);

create index eyra_conversations_owner_recent_idx
  on public.eyra_conversations (user_id, updated_date desc, id desc);

-- Prevent owner reassignment, timestamps rewritten by clients, or bypassing
-- optimistic version advancement. Clients update with WHERE version = expected.
create function public.eyra_conversation_version_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.id is distinct from old.id
     or new.user_id is distinct from old.user_id
     or new.created_date is distinct from old.created_date then
    raise exception 'EYRA conversation identity is immutable' using errcode = '23514';
  end if;
  new.version := old.version + 1;
  new.updated_date := timezone('utc', now());
  return new;
end;
$$;

create trigger eyra_conversation_version_guard_trigger
before update on public.eyra_conversations for each row
execute function public.eyra_conversation_version_guard();

create table public.eyra_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null,
  user_id uuid not null,
  sequence_number bigint not null check (sequence_number between 1 and 100000),
  role text not null check (role in ('user', 'assistant', 'tool')),
  -- Deliberately narrow: content is a text-only JSON object, not arbitrary
  -- upstream provider output or tool diagnostics.
  content jsonb not null check (
    jsonb_typeof(content) = 'object'
    and content ? 'text'
    and jsonb_typeof(content -> 'text') = 'string'
    and char_length(content ->> 'text') between 1 and 16000
    and content = jsonb_build_object('text', content ->> 'text')
    and octet_length(content::text) <= 65536
  ),
  created_date timestamptz not null default now(),
  constraint eyra_messages_parent_owner_fkey
    foreign key (conversation_id, user_id)
    references public.eyra_conversations (id, user_id)
    on delete cascade,
  unique (conversation_id, sequence_number)
);

create index eyra_messages_owner_order_idx
  on public.eyra_messages (user_id, conversation_id, sequence_number, id);

alter table public.eyra_conversations enable row level security;
alter table public.eyra_messages enable row level security;

create policy eyra_conversations_owner_select on public.eyra_conversations
  for select to authenticated using ((select auth.uid()) = user_id);
create policy eyra_conversations_owner_insert on public.eyra_conversations
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy eyra_conversations_owner_update on public.eyra_conversations
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy eyra_conversations_owner_delete on public.eyra_conversations
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy eyra_messages_owner_select on public.eyra_messages
  for select to authenticated using ((select auth.uid()) = user_id);
create policy eyra_messages_owner_insert on public.eyra_messages
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.eyra_conversations c
      where c.id = conversation_id and c.user_id = (select auth.uid())
    )
  );

-- Avoid implicit grants to unauthenticated users. Keep message records
-- append-only: owner deletes a conversation to cascade its messages.
revoke all on public.eyra_conversations from public, anon, service_role;
revoke all on public.eyra_messages from public, anon, service_role;
grant select, insert, update, delete on public.eyra_conversations to authenticated;
grant select, insert on public.eyra_messages to authenticated;

comment on table public.eyra_conversations is
  'Private EYRA threads. Retained until explicit owner deletion or auth user deletion; no automated expiry.';
comment on table public.eyra_messages is
  'Append-only text messages. Cascade-deleted with parent. No provider credentials, tokens or raw diagnostics.';


-- Extend the existing canonical EYRA contract, never Ideas. Each explicit save
-- creates an immutable snapshot; previous saved threads are not overwritten.
alter table public.eyra_messages add column sources jsonb not null default '[]'
  check (jsonb_typeof(sources) = 'array' and jsonb_array_length(sources) <= 30 and octet_length(sources::text) <= 196608);

create function public.save_eyra_conversation_snapshot(p_title text, p_messages jsonb)
returns public.eyra_conversations
language plpgsql security invoker set search_path = '' as $$
declare
  thread public.eyra_conversations;
  item jsonb;
  sequence bigint := 0;
  text_size bigint := 0;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if jsonb_typeof(p_messages) is distinct from 'array' or jsonb_array_length(p_messages) not between 1 and 30
     or octet_length(p_messages::text) > 524288 then
    raise exception 'Invalid conversation snapshot' using errcode = '22023';
  end if;
  insert into public.eyra_conversations(user_id,title) values(auth.uid(),p_title) returning * into thread;
  for item in select value from jsonb_array_elements(p_messages) loop
    if item->>'role' not in ('user','assistant') or item->>'role' is null then
      raise exception 'Invalid message role' using errcode = '22023';
    end if;
    text_size := text_size + char_length(item->>'text');
    if text_size > 120000 then raise exception 'Conversation exceeds budget' using errcode = '22023'; end if;
    sequence := sequence + 1;
    insert into public.eyra_messages(conversation_id,user_id,sequence_number,role,content,sources)
    values(thread.id,auth.uid(),sequence,item->>'role',jsonb_build_object('text',item->>'text'),coalesce(item->'sources','[]'::jsonb));
  end loop;
  return thread;
end;
$$;
revoke all on function public.save_eyra_conversation_snapshot(text,jsonb) from public,anon,service_role;
grant execute on function public.save_eyra_conversation_snapshot(text,jsonb) to authenticated;


-- Stable caller UUID makes retries atomic and idempotent under the existing owner RLS.
drop function public.save_eyra_conversation_snapshot(text,jsonb);
create function public.save_eyra_conversation_snapshot(p_title text, p_messages jsonb, p_snapshot_id uuid default gen_random_uuid())
returns public.eyra_conversations
language plpgsql security invoker set search_path = '' as $$
declare
  thread public.eyra_conversations;
  item jsonb;
  sequence bigint := 0;
  text_size bigint := 0;
  created boolean;
  existing_messages jsonb;
  expected_messages jsonb;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if jsonb_typeof(p_messages) is distinct from 'array' or jsonb_array_length(p_messages) not between 1 and 30
     or octet_length(p_messages::text) > 524288 then
    raise exception 'Invalid conversation snapshot' using errcode = '22023';
  end if;
  insert into public.eyra_conversations(id,user_id,title) values(p_snapshot_id,auth.uid(),p_title)
  -- The parent has both primary-key and composite owner/FK unique constraints.
  -- Concurrent speculative inserts may collide with either index.
  on conflict do nothing returning * into thread;
  created := found;
  if not created then
    select * into thread from public.eyra_conversations where id=p_snapshot_id and user_id=auth.uid() for update;
    if not found then raise exception 'Snapshot unavailable' using errcode='42501'; end if;
    select jsonb_agg(jsonb_build_object('role',role,'text',content->>'text','sources',sources) order by sequence_number)
    into existing_messages from public.eyra_messages where conversation_id=p_snapshot_id and user_id=auth.uid();
    select jsonb_agg(jsonb_build_object('role',value->>'role','text',value->>'text','sources',coalesce(value->'sources','[]'::jsonb)) order by ordinality)
    into expected_messages from jsonb_array_elements(p_messages) with ordinality;
    if thread.title is distinct from p_title or existing_messages is distinct from expected_messages then
      raise exception 'Snapshot ID conflicts with existing content' using errcode='23505';
    end if;
    return thread;
  end if;
  for item in select value from jsonb_array_elements(p_messages) loop
    if item->>'role' not in ('user','assistant') or item->>'role' is null then
      raise exception 'Invalid message role' using errcode = '22023';
    end if;
    text_size := text_size + char_length(item->>'text');
    if text_size > 120000 then raise exception 'Conversation exceeds budget' using errcode = '22023'; end if;
    sequence := sequence + 1;
    insert into public.eyra_messages(conversation_id,user_id,sequence_number,role,content,sources)
    values(thread.id,auth.uid(),sequence,item->>'role',jsonb_build_object('text',item->>'text'),coalesce(item->'sources','[]'::jsonb));
  end loop;
  return thread;
end;
$$;
revoke all on function public.save_eyra_conversation_snapshot(text,jsonb,uuid) from public,anon,service_role;
grant execute on function public.save_eyra_conversation_snapshot(text,jsonb,uuid) to authenticated;


-- EYRA agent execution ledger. Canonical local replay only.
-- Not approved for remote application without independently validated staging.
-- The service backend authenticates each user and is the sole writer. Authenticated
-- clients can read only their own ledger rows; there are no client write policies.
create table public.eyra_agent_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  request_hash text not null check (request_hash ~ '^[0-9a-f]{64}$'),
  input_preview text not null check (char_length(input_preview) between 1 and 300),
  status text not null default 'running'
    check (status in ('running','completed','failed','partial','cancelled','needs_review')),
  response_text text not null default '' check (char_length(response_text) <= 16000),
  action_summary jsonb not null default '[]'::jsonb
    check (jsonb_typeof(action_summary) = 'array'
      and jsonb_array_length(action_summary) <= 8
      and octet_length(action_summary::text) <= 65536),
  error_code text check (error_code is null or char_length(error_code) <= 100),
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (user_id, request_id),
  unique (id, user_id),
  check ((status = 'running' and finished_at is null)
    or (status <> 'running' and finished_at is not null))
);

create index eyra_agent_runs_owner_recent
  on public.eyra_agent_runs (user_id, started_at desc, id desc);

create table public.eyra_agent_actions (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null,
  user_id uuid not null,
  call_id text not null check (char_length(call_id) between 1 and 200),
  tool_name text not null check (char_length(tool_name) between 1 and 100),
  arguments_hash text not null check (arguments_hash ~ '^[0-9a-f]{64}$'),
  status text not null default 'started'
    check (status in ('started','succeeded','failed','needs_review')),
  outcome jsonb not null default '{}'::jsonb
    check (jsonb_typeof(outcome) = 'object' and octet_length(outcome::text) <= 32768),
  error_code text check (error_code is null or char_length(error_code) <= 100),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  constraint eyra_agent_action_owner_fk
    foreign key (run_id,user_id) references public.eyra_agent_runs(id,user_id) on delete cascade,
  unique (run_id,call_id),
  check ((status = 'started' and finished_at is null)
    or (status <> 'started' and finished_at is not null))
);

create index eyra_agent_actions_owner_run
  on public.eyra_agent_actions (user_id,run_id,started_at,id);

alter table public.eyra_agent_runs enable row level security;
alter table public.eyra_agent_actions enable row level security;

create policy eyra_agent_runs_owner_read on public.eyra_agent_runs
  for select to authenticated using ((select auth.uid()) = user_id);
create policy eyra_agent_actions_owner_read on public.eyra_agent_actions
  for select to authenticated using ((select auth.uid()) = user_id);

revoke all on public.eyra_agent_runs,public.eyra_agent_actions from public,anon,authenticated;
grant select on public.eyra_agent_runs,public.eyra_agent_actions to authenticated;
grant select,insert,update,delete on public.eyra_agent_runs,public.eyra_agent_actions to service_role;
