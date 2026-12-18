create or replace function public.save_onboarding_life_goal(
  p_expected_owner_id uuid,
  p_title text,
  p_area text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  clean_title text := nullif(pg_catalog.btrim(p_title), '');
  clean_area text := nullif(pg_catalog.btrim(p_area), '');
  goal_key text;
  saved public.life_goals;
begin
  if owner_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_expected_owner_id is null or owner_id is distinct from p_expected_owner_id then
    raise exception 'Authenticated account does not match onboarding owner' using errcode = '42501';
  end if;
  if clean_title is null or pg_catalog.char_length(clean_title) > 160 then
    raise exception 'Goal title must contain 1 to 160 characters' using errcode = '22023';
  end if;
  if clean_area is null or clean_area not in ('personal', 'research', 'study', 'work') then
    raise exception 'Goal area is invalid' using errcode = '22023';
  end if;

  goal_key := 'onboarding:' || clean_area || ':' || pg_catalog.lower(clean_title);
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner_id::text || ':' || goal_key, 0));

  select * into saved from public.life_goals
  where user_id = owner_id and data ->> 'onboarding_key' = goal_key
  limit 1 for update;
  if found then
    return pg_catalog.jsonb_build_object('id', saved.id, 'user_id', saved.user_id, 'data', saved.data,
      'created_date', saved.created_date, 'updated_date', saved.updated_date);
  end if;

  insert into public.life_goals(user_id, data)
  values(owner_id, pg_catalog.jsonb_build_object(
    'title', clean_title,
    'description', '',
    'area', clean_area,
    'status', 'active',
    'milestones', '[]'::jsonb,
    'onboarding_key', goal_key
  ))
  returning * into saved;

  return pg_catalog.jsonb_build_object('id', saved.id, 'user_id', saved.user_id, 'data', saved.data,
    'created_date', saved.created_date, 'updated_date', saved.updated_date);
end;
$$;

revoke all on function public.save_onboarding_life_goal(uuid, text, text) from public, anon;
grant execute on function public.save_onboarding_life_goal(uuid, text, text) to authenticated;

-- Remove the unbound entry point so all onboarding writes must supply the
-- account that was active when the client started the request.
revoke all on function public.save_onboarding_life_goal(text, text) from public, anon, authenticated;
drop function public.save_onboarding_life_goal(text, text);
