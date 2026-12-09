-- Serialize owner-scoped recurrence completion and deletion on the same
-- transaction lock. This coordinates the two RPCs, not arbitrary direct writes.
create or replace function public.complete_recurring_life_task(
  p_task_id uuid,
  p_expected_updated_date timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  task public.life_tasks%rowtype;
  next_task public.life_tasks%rowtype;
  next_date date;
  parent_id uuid;
  locked_series_id uuid;
  recurrence text;
begin
  if caller is null then
    raise exception 'Authentication is required' using errcode = '42501';
  end if;

  -- Determine the series before taking any row lock. Both RPCs take the
  -- same owner/series advisory lock first, including completion of a child.
  select * into task from public.life_tasks
  where id = p_task_id and user_id = caller;
  if not found then
    raise exception 'Task was not found' using errcode = 'P0002';
  end if;
  locked_series_id := coalesce(nullif(task.data ->> 'recurrence_parent_id', '')::uuid, task.id);
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'eylo-life-series:' || caller::text || ':' || locked_series_id::text, 0));
  select * into task from public.life_tasks
  where id = p_task_id and user_id = caller
  for update;
  if not found then
    raise exception 'Task was not found' using errcode = 'P0002';
  end if;
  if coalesce(nullif(task.data ->> 'recurrence_parent_id', '')::uuid, task.id) is distinct from locked_series_id then
    raise exception 'Task series changed; reload before completing it' using errcode = '40001';
  end if;

  if task.data ->> 'status' is distinct from 'done' then
    if p_expected_updated_date is not null and task.updated_date <> p_expected_updated_date then
      raise exception 'Task changed elsewhere; reload before completing it' using errcode = '40001';
    end if;
    update public.life_tasks set data = jsonb_set(data, '{status}', '"done"'::jsonb)
    where id = task.id and user_id = caller returning * into task;
  end if;

  recurrence := coalesce(task.data ->> 'recurrence', 'none');
  if recurrence not in ('daily', 'weekly', 'monthly') or nullif(task.data ->> 'due_date', '') is null then
    return jsonb_build_object('completed', to_jsonb(task), 'next', null);
  end if;

  parent_id := coalesce(nullif(task.data ->> 'recurrence_parent_id', '')::uuid, task.id);
  next_date := case recurrence
    when 'daily' then (task.data ->> 'due_date')::date + 1
    when 'weekly' then (task.data ->> 'due_date')::date + 7
    else ((task.data ->> 'due_date')::date + interval '1 month')::date
  end;

  select * into next_task from public.life_tasks
  where user_id = caller
    and data ->> 'recurrence_parent_id' = parent_id::text
    and data ->> 'recurrence_instance_date' = next_date::text
  for update;

  if not found then
    begin
      insert into public.life_tasks(user_id, data)
      values (
        caller,
        (task.data - 'status' - 'recurrence_parent_id' - 'recurrence_instance_date')
          || jsonb_build_object(
            'status', 'todo',
            'recurrence_parent_id', parent_id,
            'recurrence_instance_date', next_date,
            'due_date', next_date
          )
      )
      returning * into next_task;
    exception when unique_violation then
      select * into next_task from public.life_tasks
      where user_id = caller
        and data ->> 'recurrence_parent_id' = parent_id::text
        and data ->> 'recurrence_instance_date' = next_date::text;
    end;
  end if;

  return jsonb_build_object('completed', to_jsonb(task), 'next', to_jsonb(next_task));
end;
$$;

revoke all on function public.complete_recurring_life_task(uuid, timestamptz) from public, anon;
grant execute on function public.complete_recurring_life_task(uuid, timestamptz) to authenticated;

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

  select * into habit from public.life_tasks
  where id = p_habit_id and user_id = caller and data ->> 'kind' = 'habit';
  if not found then
    raise exception 'Habit was not found' using errcode = 'P0002';
  end if;
  series_id := coalesce(nullif(habit.data ->> 'recurrence_parent_id', '')::uuid, habit.id);
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'eylo-life-series:' || caller::text || ':' || series_id::text, 0));

  -- Revalidate after waiting: the selected habit may have been deleted or
  -- changed by another transaction before this request acquired its lock.
  select * into habit from public.life_tasks
  where id = p_habit_id and user_id = caller and data ->> 'kind' = 'habit'
  for update;
  if not found then
    raise exception 'Habit was not found' using errcode = 'P0002';
  end if;
  if coalesce(nullif(habit.data ->> 'recurrence_parent_id', '')::uuid, habit.id) is distinct from series_id then
    raise exception 'Habit series changed; reload before deleting it' using errcode = '40001';
  end if;
  -- A malformed child reference must not delete an unrelated non-habit root.
  perform 1 from public.life_tasks
  where id = series_id and user_id = caller and data ->> 'kind' = 'habit'
    and coalesce(nullif(data ->> 'recurrence_parent_id', '')::uuid, id) = id
  for update;
  if not found then
    raise exception 'Habit root was not found' using errcode = 'P0002';
  end if;

  with deleted as (
    delete from public.life_tasks
    where user_id = caller and data ->> 'kind' = 'habit'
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
