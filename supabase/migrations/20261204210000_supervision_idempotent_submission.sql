alter table public.eylo_peer_submissions add column if not exists request_id uuid;
create unique index if not exists eylo_peer_submissions_request_identity_idx
  on public.eylo_peer_submissions(user_id, request_id) where request_id is not null;

create or replace function public.submit_supervision_snapshot(
  p_request_id uuid,
  p_reviewer_id uuid,
  p_title text,
  p_content text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  saved public.eylo_peer_submissions;
begin
  if owner_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_request_id is null or p_reviewer_id is null then raise exception 'A request ID and reviewer are required' using errcode = '22023'; end if;
  if p_title is null or pg_catalog.char_length(pg_catalog.btrim(p_title)) not between 1 and 200
    or p_content is null or pg_catalog.char_length(pg_catalog.btrim(p_content)) not between 1 and 50000 then
    raise exception 'The manuscript title or content is invalid' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner_id::text || ':' || p_request_id::text, 0));
  select * into saved from public.eylo_peer_submissions
  -- The owner/request advisory lock already serializes retries. Snapshots are
  -- immutable: authenticated callers intentionally have no UPDATE privilege.
  where user_id=owner_id and request_id=p_request_id limit 1;
  if found then
    if saved.reviewer_id is distinct from p_reviewer_id or saved.title is distinct from p_title or saved.content is distinct from p_content then
      raise exception 'The submission retry key belongs to different content' using errcode = '22023';
    end if;
    return pg_catalog.to_jsonb(saved);
  end if;

  insert into public.eylo_peer_submissions(user_id, reviewer_id, title, content, request_id)
  values(owner_id, p_reviewer_id, p_title, p_content, p_request_id)
  returning * into saved;
  return pg_catalog.to_jsonb(saved);
end;
$$;

revoke all on function public.submit_supervision_snapshot(uuid, uuid, text, text) from public, anon;
grant execute on function public.submit_supervision_snapshot(uuid, uuid, text, text) to authenticated;
