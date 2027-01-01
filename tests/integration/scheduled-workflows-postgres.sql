begin;
insert into auth.users(id) values ('e1e1e1e1-0000-4000-8000-000000000001'),('e2e2e2e2-0000-4000-8000-000000000002');
-- Saved by their owners, as the app does.
set local role authenticated;
set local request.jwt.claim.sub = 'e1e1e1e1-0000-4000-8000-000000000001';
insert into public.projects(id,user_id,data) values ('e6666666-0000-4000-8000-000000000001',auth.uid(),jsonb_build_object(
 'title','A','product_workbench',jsonb_build_object('workflows',jsonb_build_object('version',1,'records',jsonb_build_array(
  jsonb_build_object('version',1,'id','e7777777-0000-4000-8000-000000000001','title','Daily','steps',E'Read\nWrite','schedule','daily','schedule_start',(timezone('utc',now())::date-3)::text),
  jsonb_build_object('version',1,'id','e7777777-0000-4000-8000-000000000002','title','Weekly','steps','Review','schedule','weekly','schedule_start',(timezone('utc',now())::date-9)::text),
  jsonb_build_object('version',1,'id','e7777777-0000-4000-8000-000000000003','title','Future','steps','Later','schedule','monthly','schedule_start',(timezone('utc',now())::date+1)::text),
  jsonb_build_object('version',1,'id','e7777777-0000-4000-8000-000000000004','title','Manual','steps','Never'),
  jsonb_build_object('version',1,'id','e7777777-0000-4000-8000-000000000005','title','Broken','steps','','schedule','daily','schedule_start',(timezone('utc',now())::date)::text))))));
set local request.jwt.claim.sub = 'e2e2e2e2-0000-4000-8000-000000000002';
insert into public.projects(id,user_id,data) values ('e6666666-0000-4000-8000-000000000002',auth.uid(),jsonb_build_object(
 'title','B','product_workbench',jsonb_build_object('workflows',jsonb_build_object('version',1,'records',jsonb_build_array(
  jsonb_build_object('version',1,'id','e7777777-0000-4000-8000-000000000006','title','Monthly','steps','Report','schedule','monthly','schedule_start',(timezone('utc',now())::date - interval '2 months')::date::text))))));
-- Signed-in users cannot start the scheduler.
do $$ begin
  begin perform public.run_scheduled_workflows(timezone('utc',now())::date); raise exception 'user ran the scheduler';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set local request.jwt.claim.sub = '';
-- A full history must not block the schedule, and manual runs must survive.
update public.projects set data = jsonb_set(data,'{product_workflow_runs}',(
 select jsonb_agg(case when n <= 60 then jsonb_build_object('id',gen_random_uuid(),'scheduled_for','2026-01-01') else jsonb_build_object('id',gen_random_uuid()) end order by n)
 from generate_series(1,100) n)) where id='e6666666-0000-4000-8000-000000000001';
set local role service_role;
do $$ declare result jsonb; begin
  result = public.run_scheduled_workflows(timezone('utc',now())::date);
  if result <> '{"created":3,"skipped":0,"failed":1,"busy":false}' then raise exception 'first run: %', result; end if;
  result = public.run_scheduled_workflows(timezone('utc',now())::date);
  if result <> '{"created":0,"skipped":3,"failed":1,"busy":false}' then raise exception 'repeat run: %', result; end if;
  begin perform public.run_scheduled_workflows('2020-01-01'); raise exception 'past date accepted';
  exception when invalid_parameter_value then null; end;
end $$;
reset role;
do $$ declare runs jsonb; begin
  if coalesce(current_setting('request.jwt.claim.sub',true),'') <> '' then raise exception 'owner identity leaked'; end if;
  if (select count(*) from public.life_tasks where user_id='e1e1e1e1-0000-4000-8000-000000000001') <> 3
    or (select count(*) from public.life_tasks where user_id='e2e2e2e2-0000-4000-8000-000000000002') <> 1 then raise exception 'task counts'; end if;
  if not exists (select 1 from public.life_tasks where data->>'title'='Review' and data->>'due_date'=(timezone('utc',now())::date-2)::text
    and data->>'project_id'='e6666666-0000-4000-8000-000000000001') then raise exception 'weekly occurrence'; end if;
  if (select count(*) from public.notifications where data->>'type'='automation') <> 3 then raise exception 'notifications'; end if;
  select data->'product_workflow_runs' into runs from public.projects where id='e6666666-0000-4000-8000-000000000001';
  if jsonb_array_length(runs) > 81 then raise exception 'history not trimmed: %', jsonb_array_length(runs); end if;
  if (select count(*) from jsonb_array_elements(runs) r where not r ? 'scheduled_for') <> 40 then raise exception 'manual history lost'; end if;
  if (select count(*) from jsonb_array_elements(runs) r where r ? 'workflow_id' and r ? 'scheduled_for') <> 2 then raise exception 'runs not recorded'; end if;
end $$;
rollback;
