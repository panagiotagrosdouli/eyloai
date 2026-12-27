create table if not exists public.research_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  query text not null check (char_length(trim(query)) between 1 and 500),
  result jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists research_runs_user_query_created_idx
  on public.research_runs (user_id, query, created_at desc);

alter table public.research_runs enable row level security;

drop policy if exists "Users manage own research runs" on public.research_runs;
create policy "Users manage own research runs"
  on public.research_runs
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.research_runs from anon;
grant select, insert on public.research_runs to authenticated;
