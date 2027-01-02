-- Run saved project workflows on the schedule their owner chose.
-- The schedule lives in the saved workflow record: schedule = daily | weekly |
-- monthly, schedule_start = YYYY-MM-DD. Each run acts as the owner through the
-- existing run_project_task_workflow, so the same ownership checks, account
-- lock, task validation and daily budget apply.
create function public.run_scheduled_workflows(p_today date, p_limit integer default 100)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  candidate record;
  workflow jsonb;
  project public.projects;
  runs jsonb;
  run jsonb;
  start_date date;
  due_on date;
  months integer;
  run_id uuid;
  excess integer;
  created integer = 0;
  skipped integer = 0;
  failed integer = 0;
  previous_claims text = current_setting('request.jwt.claims', true);
  previous_sub text = current_setting('request.jwt.claim.sub', true);
begin
  if p_today is null or abs(p_today - timezone('utc', now())::date) > 1 then
    raise exception 'Run date must be today' using errcode = '22023';
  end if;
  if p_limit is null or p_limit not between 1 and 500 then
    raise exception 'Run limit must be between 1 and 500' using errcode = '22023';
  end if;
  -- Overlapping scheduler calls must not process the same schedules twice.
  if not pg_try_advisory_xact_lock(hashtext('eylo-scheduled-workflows')) then
    return jsonb_build_object('created', 0, 'skipped', 0, 'failed', 0, 'busy', true);
  end if;

  <<projects>>
  for candidate in
    select p.id, p.user_id from public.projects p
    where p.user_id is not null
      and p.data @? '$.product_workbench.workflows.records[*] ? (@.schedule == "daily" || @.schedule == "weekly" || @.schedule == "monthly")'
    order by p.updated_date, p.id
  loop
    for workflow in
      select value from public.projects p,
        jsonb_array_elements(case when jsonb_typeof(p.data #> '{product_workbench,workflows,records}') = 'array'
          then p.data #> '{product_workbench,workflows,records}' else '[]'::jsonb end)
      where p.id = candidate.id
        and value ->> 'schedule' in ('daily', 'weekly', 'monthly')
    loop
      exit projects when created >= p_limit;
      begin
        start_date = (workflow ->> 'schedule_start')::date;
        if start_date is null then
          raise exception 'Schedule has no start date' using errcode = '22023';
        end if;
        if start_date > p_today then continue; end if;
        -- Latest occurrence only: a missed check runs late, but never in bulk.
        due_on = case workflow ->> 'schedule'
          when 'daily' then p_today
          when 'weekly' then start_date + 7 * ((p_today - start_date) / 7)
        end;
        if due_on is null then
          months = (extract(year from p_today)::integer - extract(year from start_date)::integer) * 12
            + extract(month from p_today)::integer - extract(month from start_date)::integer;
          due_on = (start_date + make_interval(months => months))::date;
          if due_on > p_today then
            due_on = (start_date + make_interval(months => months - 1))::date;
          end if;
        end if;
        run_id = md5('eylo-scheduled-workflow:' || (workflow ->> 'id') || ':' || due_on::text)::uuid;

        select * into project from public.projects where id = candidate.id for update;
        runs = coalesce(project.data -> 'product_workflow_runs', '[]'::jsonb);
        if exists (select 1 from jsonb_array_elements(runs) r where r ->> 'id' = run_id::text) then
          skipped = skipped + 1;
          continue;
        end if;

        -- Keep room in the 100-run history: drop only the oldest scheduled runs.
        excess = jsonb_array_length(runs) - 79;
        if excess > 0 then
          select coalesce(jsonb_agg(value order by position), '[]'::jsonb) into runs
          from (
            select value, position, value ? 'scheduled_for' as scheduled,
              row_number() over (partition by value ? 'scheduled_for' order by position) as age
            from jsonb_array_elements(runs) with ordinality item(value, position)
          ) history
          where not (scheduled and age <= excess);
          update public.projects set data = jsonb_set(data, '{product_workflow_runs}', runs)
          where id = project.id returning * into project;
        end if;

        perform set_config('request.jwt.claim.sub', candidate.user_id::text, true);
        perform set_config('request.jwt.claims',
          jsonb_build_object('sub', candidate.user_id, 'role', 'authenticated')::text, true);
        run = public.run_project_task_workflow(
          project.id, (workflow ->> 'id')::uuid, run_id, project.updated_date);

        update public.life_tasks set data = data || jsonb_build_object('due_date', due_on::text)
        where user_id = candidate.user_id
          and id in (select value::uuid from jsonb_array_elements_text(run -> 'task_ids'));
        update public.projects set data = jsonb_set(data, '{product_workflow_runs}', (
          select jsonb_agg(case when value ->> 'id' = run_id::text
            then value || jsonb_build_object('scheduled_for', due_on::text) else value end order by position)
          from jsonb_array_elements(data -> 'product_workflow_runs') with ordinality item(value, position)))
        where id = project.id;
        insert into public.notifications (user_id, data) values (candidate.user_id, jsonb_build_object(
          'type', 'automation',
          'title', left('Automation ran: ' || (workflow ->> 'title'), 160),
          'message', jsonb_array_length(run -> 'task_ids') || ' new task(s) in Life, due ' || due_on::text || '.',
          'priority', 'medium',
          'read', false,
          'createdAt', to_char(timezone('utc', now()), 'YYYY-MM-DD"T"HH24:MI:SS"Z"')));
        created = created + 1;
      exception when others then
        -- One invalid or exhausted workflow must not stop the others.
        failed = failed + 1;
        raise warning 'Scheduled workflow failed: %', sqlstate;
      end;
      perform set_config('request.jwt.claim.sub', coalesce(previous_sub, ''), true);
      perform set_config('request.jwt.claims', coalesce(previous_claims, ''), true);
    end loop;
  end loop;
  perform set_config('request.jwt.claim.sub', coalesce(previous_sub, ''), true);
  perform set_config('request.jwt.claims', coalesce(previous_claims, ''), true);
  return jsonb_build_object('created', created, 'skipped', skipped, 'failed', failed, 'busy', false);
end;
$$;

revoke all on function public.run_scheduled_workflows(date, integer) from public, anon, authenticated;
grant execute on function public.run_scheduled_workflows(date, integer) to service_role;
