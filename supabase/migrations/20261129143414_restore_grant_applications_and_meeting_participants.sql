-- Canonical SQL recorded in Supabase migration history for 20261129143414_restore_grant_applications_and_meeting_participants.sql
-- This file preserves the applied remote version so preview branches can reconcile history safely.

create function public.set_updated_date() returns trigger language plpgsql set search_path = '' as $$ begin new.updated_date = now(); return new; end; $$;
-- Each grant application belongs to one authenticated user's saved notice and
-- one of that same user's projects. The version column supports compare-and-set
-- writes so concurrent tabs cannot silently replace each other's work.
create unique index if not exists saved_opportunities_id_user_unique
  on public.saved_opportunities (id, user_id);
create unique index if not exists projects_id_user_unique
  on public.projects (id, user_id);

create table if not exists public.grant_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  saved_opportunity_id uuid not null,
  project_id uuid not null,
  status text not null default 'researching'
    check (status in ('researching', 'go_no_go', 'drafting', 'internal_review', 'submitted', 'declined', 'awarded')),
  notes text not null default '' check (char_length(notes) <= 20000),
  draft jsonb,
  version integer not null default 1 check (version > 0),
  created_date timestamptz not null default timezone('utc', now()),
  updated_date timestamptz not null default timezone('utc', now()),
  constraint grant_applications_opportunity_owner_fk
    foreign key (saved_opportunity_id, user_id)
    references public.saved_opportunities (id, user_id) on delete cascade,
  constraint grant_applications_project_owner_fk
    foreign key (project_id, user_id)
    references public.projects (id, user_id) on delete cascade,
  constraint grant_applications_pair_unique unique (user_id, saved_opportunity_id, project_id)
);

create index if not exists grant_applications_user_updated_idx
  on public.grant_applications (user_id, updated_date desc);

alter table public.grant_applications enable row level security;
revoke all on public.grant_applications from anon;
grant select, insert, update, delete on public.grant_applications to authenticated;

drop policy if exists "Users manage own grant applications" on public.grant_applications;
create policy "Users manage own grant applications"
  on public.grant_applications for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop trigger if exists grant_applications_set_updated_date on public.grant_applications;
create trigger grant_applications_set_updated_date
  before update on public.grant_applications
  for each row execute function public.set_updated_date();


-- Native EYLO meeting invitation and membership records.
-- Apply through the project's reviewed Supabase migration workflow; this file
-- is not applied automatically to production.
create table if not exists public.meeting_participants (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  invited_email text not null,
  user_id uuid references auth.users(id) on delete cascade,
  role text not null default 'participant' check (role in ('host', 'participant')),
  status text not null default 'invited' check (status in ('invited', 'accepted', 'revoked')),
  invite_token_hash text,
  invited_by uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz,
  accepted_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_date timestamptz not null default timezone('utc', now()),
  constraint meeting_participants_meeting_email_unique unique (meeting_id, invited_email),
  constraint meeting_participants_token_hash_format check (invite_token_hash is null or invite_token_hash ~ '^[a-f0-9]{64}$')
);

create index if not exists meeting_participants_user_meeting_idx
  on public.meeting_participants(user_id, meeting_id) where status = 'accepted';
create index if not exists meeting_participants_owner_meeting_idx
  on public.meeting_participants(owner_user_id, meeting_id);
create unique index if not exists meeting_participants_invite_token_idx
  on public.meeting_participants(invite_token_hash) where invite_token_hash is not null;

alter table public.meeting_participants enable row level security;
revoke all on public.meeting_participants from anon;
-- Keep invitation writes behind the authenticated server endpoint. Browser
-- clients must not be able to set status=accepted or bind a user_id directly.
grant select on public.meeting_participants to authenticated;

drop policy if exists "Meeting owners and invited members read participants" on public.meeting_participants;
create policy "Meeting owners and invited members read participants"
  on public.meeting_participants for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1 from public.meetings m
      where m.id = meeting_participants.meeting_id
        and m.user_id = (select auth.uid())
    )
  );

drop policy if exists "Meeting owners manage participants" on public.meeting_participants;

drop trigger if exists meeting_participants_set_updated_date on public.meeting_participants;
create trigger meeting_participants_set_updated_date
  before update on public.meeting_participants
  for each row execute function public.set_updated_date();

revoke all on public.grant_applications, public.meeting_participants from public, anon, authenticated;
grant select,insert,update,delete on public.grant_applications to authenticated;
grant select on public.meeting_participants to authenticated;
grant select,insert,update,delete on public.meeting_participants to service_role;
