-- Forward-only peer access hardening. No manuscript or review content is deleted.
-- An author retains their manuscript and submitted feedback. A disconnected
-- reviewer retains their own feedback but cannot read or modify the manuscript.
alter table public.eylo_peer_submissions add column if not exists authorization_connection_id uuid references public.eylo_connections(id) on delete set null;
-- Bind legacy snapshots only to a currently accepted relationship that predates
-- the snapshot; ambiguous or disconnected historical grants fail closed.
update public.eylo_peer_submissions s set authorization_connection_id=c.id
from public.eylo_connections c
where s.authorization_connection_id is null and c.status='accepted'
and c.created_date <= s.created_date and c.updated_date <= s.created_date
and ((c.user_id=s.user_id and c.recipient_id=s.reviewer_id) or (c.recipient_id=s.user_id and c.user_id=s.reviewer_id));

create or replace function private.eylo_bind_peer_connection() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is distinct from new.user_id then raise exception 'Author required' using errcode='42501'; end if;
  select c.id into new.authorization_connection_id from public.eylo_connections c
  where c.status='accepted' and ((c.user_id=new.user_id and c.recipient_id=new.reviewer_id)
  or (c.recipient_id=new.user_id and c.user_id=new.reviewer_id)) for share;
  if new.authorization_connection_id is null then raise exception 'Active accepted connection required' using errcode='42501'; end if;
  return new;
end $$;
revoke all on function private.eylo_bind_peer_connection() from public, anon, authenticated;
create trigger bind_peer_connection before insert on public.eylo_peer_submissions
for each row execute function private.eylo_bind_peer_connection();

drop policy submissions_read on public.eylo_peer_submissions;
create policy submissions_read on public.eylo_peer_submissions for select to authenticated using (
 user_id=auth.uid() or (reviewer_id=auth.uid() and exists (
 select 1 from public.eylo_connections c where c.id=eylo_peer_submissions.authorization_connection_id and c.status='accepted'
 and ((c.user_id=eylo_peer_submissions.user_id and c.recipient_id=auth.uid()) or (c.recipient_id=eylo_peer_submissions.user_id and c.user_id=auth.uid())))));
drop policy submissions_insert on public.eylo_peer_submissions;
create policy submissions_insert on public.eylo_peer_submissions for insert to authenticated with check (
 user_id=auth.uid() and exists(select 1 from public.eylo_connections c
 where c.id=eylo_peer_submissions.authorization_connection_id and c.status='accepted'
 and ((c.user_id=auth.uid() and c.recipient_id=eylo_peer_submissions.reviewer_id) or (c.recipient_id=auth.uid() and c.user_id=eylo_peer_submissions.reviewer_id))));
drop policy reviews_update on public.eylo_peer_reviews;
create policy reviews_update on public.eylo_peer_reviews for update to authenticated using (
 user_id=auth.uid() and status='draft' and exists(select 1 from public.eylo_peer_submissions s where s.id=eylo_peer_reviews.submission_id and s.reviewer_id=auth.uid()))
 with check(user_id=auth.uid() and status in('draft','submitted') and exists(select 1 from public.eylo_peer_submissions s where s.id=eylo_peer_reviews.submission_id and s.reviewer_id=auth.uid()));
-- Existing reviews_insert already checks visibility of the assigned submission.
-- Lock the exact authorization row for review writes, serializing against disconnect.
create or replace function private.eylo_lock_review_connection() returns trigger
language plpgsql security definer set search_path = '' as $$
declare connection_id uuid;
begin
 if auth.uid() is distinct from new.user_id then raise exception 'Reviewer required' using errcode='42501'; end if;
 select c.id into connection_id from public.eylo_peer_submissions s join public.eylo_connections c on c.id=s.authorization_connection_id
 where s.id=new.submission_id and s.reviewer_id=auth.uid() and c.status='accepted'
 and ((c.user_id=s.user_id and c.recipient_id=s.reviewer_id) or (c.recipient_id=s.user_id and c.user_id=s.reviewer_id)) for share of c;
 if connection_id is null then raise exception 'Review authorization revoked' using errcode='42501'; end if;
 return new;
end $$;
revoke all on function private.eylo_lock_review_connection() from public, anon, authenticated;
create trigger lock_review_connection before insert or update on public.eylo_peer_reviews for each row execute function private.eylo_lock_review_connection();
create index eylo_peer_submissions_connection_idx on public.eylo_peer_submissions(authorization_connection_id);

-- Retain historical duplicates verbatim: reserve new revisions in a separate
-- private counter keyed by author, reviewer and normalized manuscript title.
-- The primary key serializes allocations; stale requested versions fail closed.
create table private.eylo_supervision_revision_counters (
 author_id uuid not null references auth.users(id) on delete cascade,
 reviewer_id uuid not null references auth.users(id) on delete cascade,
 manuscript_key text not null,
 last_version integer not null check(last_version between 1 and 100),
 primary key(author_id,reviewer_id,manuscript_key)
);
revoke all on private.eylo_supervision_revision_counters from public, anon, authenticated;
insert into private.eylo_supervision_revision_counters(author_id,reviewer_id,manuscript_key,last_version)
select s.user_id,s.reviewer_id,lower(btrim(m.parts[2])),max(m.parts[1]::integer)
from public.eylo_peer_submissions s
cross join lateral (select regexp_match(s.title,'^EYLO Supervision · v([1-9][0-9]{0,2}) · (.+)$') parts) m
-- Deleted reviewers leave manuscripts with NULL reviewer_id. Preserve the
-- snapshot but do not allocate a revision counter without a reviewer.
where s.reviewer_id is not null and m.parts is not null and m.parts[1]::integer between 1 and 100
group by 1,2,3;
create or replace function private.eylo_reserve_supervision_revision() returns trigger
language plpgsql security definer set search_path = '' as $$
declare parts text[]; requested integer; reserved integer; manuscript text;
begin
 if new.title not like 'EYLO Supervision · v%' then return new; end if;
 parts := regexp_match(new.title,'^EYLO Supervision · v([1-9][0-9]{0,2}) · (.+)$');
 if parts is null then raise exception 'Invalid supervision revision title' using errcode='22023'; end if;
 requested := parts[1]::integer; manuscript := lower(btrim(parts[2]));
 if requested not between 1 and 100 or length(manuscript) not between 1 and 160 then raise exception 'Invalid supervision revision' using errcode='22023'; end if;
 insert into private.eylo_supervision_revision_counters as c(author_id,reviewer_id,manuscript_key,last_version)
 values(new.user_id,new.reviewer_id,manuscript,requested)
 on conflict(author_id,reviewer_id,manuscript_key) do update set last_version=excluded.last_version
 where c.last_version+1=excluded.last_version returning last_version into reserved;
 if reserved is null then raise exception 'Stale supervision revision: reload before retrying' using errcode='40001'; end if;
 return new;
end $$;
revoke all on function private.eylo_reserve_supervision_revision() from public, anon, authenticated;
create trigger reserve_supervision_revision before insert on public.eylo_peer_submissions for each row execute function private.eylo_reserve_supervision_revision();
