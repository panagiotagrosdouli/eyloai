create or replace function public.delete_life_habit_series(p_habit_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  habit public.life_tasks%rowtype;
  series_id uuid;
  deleted_ids jsonb;
begin
  if caller is null then
    raise exception 'Authentication is required' using errcode = '42501';
  end if;

  select * into habit
  from public.life_tasks
  where id = p_habit_id and user_id = caller and data ->> 'kind' = 'habit'
  for update;
  if not found then
    raise exception 'Habit was not found' using errcode = 'P0002';
  end if;

  if coalesce(habit.data ->> 'recurrence_parent_id', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
    series_id := (habit.data ->> 'recurrence_parent_id')::uuid;
  else
    series_id := habit.id;
  end if;

  -- Wait for any in-flight completion before taking the delete statement's
  -- snapshot, so a newly-created occurrence cannot be left behind.
  perform 1
  from public.life_tasks
  where user_id = caller
    and (id = series_id or data ->> 'recurrence_parent_id' = series_id::text)
  for update;

  with deleted as (
    delete from public.life_tasks
    where user_id = caller
      and (id = series_id or data ->> 'recurrence_parent_id' = series_id::text)
    returning id
  )
  select coalesce(jsonb_agg(id order by id), '[]'::jsonb) into deleted_ids from deleted;

  if not deleted_ids @> jsonb_build_array(series_id) then
    raise exception 'Habit series was not deleted' using errcode = 'P0002';
  end if;

  return jsonb_build_object(
    'habit_id', p_habit_id,
    'series_id', series_id,
    'owner_id', caller,
    'deleted_ids', deleted_ids
  );
end;
$$;

revoke all on function public.delete_life_habit_series(uuid) from public, anon;
grant execute on function public.delete_life_habit_series(uuid) to authenticated;
