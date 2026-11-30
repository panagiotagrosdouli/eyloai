-- Complete a recurring task and materialize its next occurrence together.
-- The unique recurrence-instance index remains the final concurrency guard.
create or replace function public.complete_life_task_occurrence(
  p_task_id uuid,
  p_expected_updated_date timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_task public.life_tasks%rowtype;
  completed_task public.life_tasks%rowtype;
  next_task public.life_tasks%rowtype;
  recurrence text;
  next_date date;
  parent_id uuid;
  replayed boolean := false;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select t.* into current_task
  from public.life_tasks t
  where t.id = p_task_id and t.user_id = auth.uid()
  for update;
  if not found then
    raise exception 'Task unavailable' using errcode = '42501';
  end if;

  if coalesce(current_task.data ->> 'status', 'todo') = 'done' then
    replayed := true;
    completed_task := current_task;
  else
    if current_task.updated_date is distinct from p_expected_updated_date then
      raise exception 'Task changed since it was loaded' using errcode = '40001';
    end if;
    update public.life_tasks t
    set data = jsonb_set(t.data, '{status}', '"done"'::jsonb, true),
        updated_date = timezone('utc', now())
    where t.id = current_task.id and t.user_id = auth.uid()
    returning t.* into completed_task;
  end if;

  recurrence := coalesce(completed_task.data ->> 'recurrence', 'none');
  if recurrence = 'none' then
    return jsonb_build_object(
      'status', 'completed', 'task', to_jsonb(completed_task),
      'occurrence', null, 'replayed', replayed
    );
  end if;

  if recurrence not in ('daily', 'weekly', 'monthly') then
    raise exception 'Task recurrence is invalid' using errcode = '23514';
  end if;
  if nullif(completed_task.data ->> 'due_date', '') is null then
    raise exception 'Recurring task has no due date' using errcode = '23514';
  end if;
  next_date := case recurrence
    when 'daily' then (completed_task.data ->> 'due_date')::date + 1
    when 'weekly' then (completed_task.data ->> 'due_date')::date + 7
    else ((completed_task.data ->> 'due_date')::date + interval '1 month')::date
  end;
  parent_id := coalesce(
    nullif(completed_task.data ->> 'recurrence_parent_id', '')::uuid,
    completed_task.id
  );

  select t.* into next_task
  from public.life_tasks t
  where t.user_id = auth.uid()
    and t.data ->> 'recurrence_parent_id' = parent_id::text
    and t.data ->> 'recurrence_instance_date' = next_date::text
  for update;

  if not found then
    insert into public.life_tasks(user_id, data)
    values (
      auth.uid(),
      completed_task.data || jsonb_build_object(
        'status', 'todo',
        'due_date', next_date::text,
        'recurrence_parent_id', parent_id::text,
        'recurrence_instance_date', next_date::text
      )
    )
    on conflict do nothing
    returning * into next_task;

    -- A concurrent completion may have inserted this same occurrence. The
    -- unique expression index makes the follow-up lookup deterministic.
    if next_task.id is null then
      select t.* into next_task
      from public.life_tasks t
      where t.user_id = auth.uid()
        and t.data ->> 'recurrence_parent_id' = parent_id::text
        and t.data ->> 'recurrence_instance_date' = next_date::text;
    end if;
  end if;

  if next_task.id is null then
    raise exception 'Next recurring task could not be confirmed' using errcode = '23514';
  end if;

  return jsonb_build_object(
    'status', 'completed', 'task', to_jsonb(completed_task),
    'occurrence', to_jsonb(next_task), 'replayed', replayed
  );
end;
$$;

revoke all on function public.complete_life_task_occurrence(uuid, timestamptz) from public, anon;
grant execute on function public.complete_life_task_occurrence(uuid, timestamptz) to authenticated;
