-- Determine capabilities before switching to the authenticated fixture role.
\echo DATABASE_STAGE: complete-products-start
select to_regprocedure('public.save_onboarding_life_goal(uuid,text,text)') is not null as onboarding_rpc_present,
       to_regprocedure('public.submit_supervision_snapshot(uuid,uuid,text,text)') is not null as submission_rpc_present \gset
create function pg_temp.verify_products(ok boolean,message text) returns void language plpgsql as $$begin if ok is distinct from true then raise exception 'Product assertion failed: %',message;end if;end$$;
insert into auth.users(id) values('00000000-0000-4000-8000-000000000003') on conflict do nothing;
set role authenticated;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
insert into eylo_directory(user_id,display_name,visible) values(auth.uid(),'A public display',true);
insert into saved_papers(id,user_id,data) values
 ('b1000000-0000-4000-8000-000000000001',auth.uid(),'{"source_id":"atomic-gap-paper-1","title":"Selected paper one","authors":"A. Author","year":2025}'),
 ('b1000000-0000-4000-8000-000000000002',auth.uid(),'{"source_id":"atomic-gap-paper-2","title":"Selected paper two","authors":"B. Author","year":2024}');
do $$declare result jsonb; project_id uuid;begin
 if to_regprocedure('public.create_research_project_with_papers(text,text,text,jsonb)') is null then
   raise notice 'SKIP atomic research project assertions: RPC is not part of this curated restoration schema';
   return;
 end if;
 execute 'select public.create_research_project_with_papers($1, $2, $3, $4)'
   into result using 'Project from a candidate gap','Question from the selected sample','Candidate only; uncertainty retained.',
   '[{"paper_id":"b1000000-0000-4000-8000-000000000001"},{"paper_id":"b1000000-0000-4000-8000-000000000002"}]'::jsonb;
 project_id:=(result->'project'->>'id')::uuid;
 perform pg_temp.verify_products((result->'project'->>'user_id')=auth.uid()::text,'atomic research project belongs to caller');
 perform pg_temp.verify_products(jsonb_array_length(result->'papers')=2,'atomic research project snapshots selected papers');
 perform pg_temp.verify_products((select jsonb_array_length(data->'evidence_papers')=2 from projects where id=project_id and user_id=auth.uid()),'project commits all selected evidence links');
 begin
   execute 'select public.create_research_project_with_papers($1, $2, $3, $4)'
     using 'Must roll back','Question','Candidate', '[{"paper_id":"b1000000-0000-4000-8000-000000000099"}]'::jsonb;
   raise exception 'A missing paper unexpectedly created a project';
 exception when no_data_found then null; end;
 perform pg_temp.verify_products((select count(*)=0 from projects where user_id=auth.uid() and data->>'title'='Must roll back'),'failed evidence validation leaves no partial project');
end$$;
insert into eylo_teams(id,user_id,name) values('a0000000-0000-4000-8000-000000000001',auth.uid(),'Private team');
\if :onboarding_rpc_present
\echo DATABASE_STAGE: onboarding-start
do $$declare first_goal jsonb;retry_goal jsonb;begin
  if to_regprocedure('public.save_onboarding_life_goal(uuid,text,text)') is null then
    raise exception 'Personalized onboarding goal RPC is missing';
  end if;
  begin
    perform public.save_onboarding_life_goal('00000000-0000-4000-8000-000000000002'::uuid,'Wrong owner sentinel','research');
    raise exception 'Onboarding RPC accepted a different expected owner';
  exception when insufficient_privilege then null; end;
  perform pg_temp.verify_products((select count(*)=0 from life_goals where data->>'title'='Wrong owner sentinel'),'mismatched expected owner leaves no goal row');
  first_goal := public.save_onboarding_life_goal(auth.uid(),'Finish my literature review','research');
  retry_goal := public.save_onboarding_life_goal(auth.uid(),'Finish my literature review','research');
  perform pg_temp.verify_products(first_goal->>'id'=retry_goal->>'id','onboarding goal retry returns the canonical goal');
  perform pg_temp.verify_products(first_goal->>'user_id'=auth.uid()::text,'onboarding goal belongs to the authenticated owner');
  perform pg_temp.verify_products((select count(*)=1 from life_goals where user_id=auth.uid() and data->>'onboarding_key'='onboarding:research:finish my literature review'),'onboarding goal has one canonical stored row');
end$$;
\endif
\echo DATABASE_STAGE: onboarding-complete
insert into life_tasks(id,user_id,data) values('b0000000-0000-4000-8000-000000000001',auth.uid(),'{"title":"Daily writing","status":"todo","recurrence":"daily","due_date":"2026-11-29","area":"personal","kind":"habit"}');
do $$declare first_result jsonb;second_result jsonb;begin
 if to_regprocedure('public.complete_recurring_life_task(uuid,timestamp with time zone)') is null then
   raise notice 'SKIP atomic recurrence assertions: RPC is not part of this curated restoration schema';
   return;
 end if;
 execute 'select public.complete_recurring_life_task($1, $2)' into first_result
   using 'b0000000-0000-4000-8000-000000000001'::uuid, null::timestamptz;
 perform pg_temp.verify_products(first_result->'completed'->'data'->>'status'='done','atomic recurrence completion marks the task done');
 perform pg_temp.verify_products((select count(*)=1 from life_tasks where data->>'recurrence_parent_id'='b0000000-0000-4000-8000-000000000001' and data->>'recurrence_instance_date'='2026-11-30'),'atomic recurrence completion creates exactly one next task');
 execute 'select public.complete_recurring_life_task($1, $2)' into second_result
   using 'b0000000-0000-4000-8000-000000000001'::uuid, null::timestamptz;
 perform pg_temp.verify_products((select count(*)=1 from life_tasks where data->>'recurrence_parent_id'='b0000000-0000-4000-8000-000000000001' and data->>'recurrence_instance_date'='2026-11-30'),'recurrence completion retry is idempotent');
end$$;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
\echo DATABASE_STAGE: habit-delete-start
do $$begin
 if to_regprocedure('public.delete_life_habit_series(uuid)') is null then
   raise notice 'SKIP atomic habit deletion assertions: RPC is not part of this curated restoration schema';
   return;
 end if;
 begin
   perform public.delete_life_habit_series('b0000000-0000-4000-8000-000000000001');
   raise exception 'Another user deleted this habit series';
 exception when no_data_found then null; end;
end$$;
\echo DATABASE_STAGE: habit-delete-complete
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
\echo DATABASE_STAGE: habit-delete-owner-start
do $$declare result jsonb;begin
 if to_regprocedure('public.delete_life_habit_series(uuid)') is null then return; end if;
 result := public.delete_life_habit_series('b0000000-0000-4000-8000-000000000001');
 perform pg_temp.verify_products(result->>'owner_id'=auth.uid()::text,'habit deletion receipt is bound to the authenticated owner');
 perform pg_temp.verify_products(jsonb_array_length(result->'deleted_ids')=2,'habit deletion receipt confirms root and saved occurrence');
 perform pg_temp.verify_products((select count(*)=0 from life_tasks where id='b0000000-0000-4000-8000-000000000001' or data->>'recurrence_parent_id'='b0000000-0000-4000-8000-000000000001'),'habit series deletion removes the root and all saved occurrences atomically');
end$$;
\echo DATABASE_STAGE: habit-delete-owner-complete
insert into eylo_feedback(id,user_id,category,body) values('a0000000-0000-4000-8000-000000000010',auth.uid(),'bug','Private A feedback');
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
insert into eylo_directory(user_id,display_name,visible) values(auth.uid(),'B public display',true);
select pg_temp.verify_products((select count(*)=0 from eylo_teams),'uninvited B cannot read team');
select pg_temp.verify_products((select count(*)=0 from eylo_feedback),'B cannot read A feedback');
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
insert into eylo_connections(id,user_id,recipient_id) values('a0000000-0000-4000-8000-000000000002',auth.uid(),'00000000-0000-0000-0000-000000000002');
insert into eylo_team_invites(id,team_id,user_id,recipient_id) values('a0000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000001',auth.uid(),'00000000-0000-0000-0000-000000000002');
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
select pg_temp.verify_products((select count(*)=1 from eylo_teams),'pending invite reveals only team metadata');
update eylo_connections set status='accepted' where id='a0000000-0000-4000-8000-000000000002';
do $$begin begin insert into eylo_team_members(team_id,user_id,role) values('a0000000-0000-4000-8000-000000000001',auth.uid(),'admin');raise exception 'Self promotion accepted';exception when insufficient_privilege then null;end;end$$;
do $$declare accepted jsonb;retry jsonb;begin
 if to_regprocedure('public.accept_eylo_team_invite(uuid)') is null then
   raise notice 'SKIP atomic team invitation assertions: RPC is not part of this curated restoration schema';
   return;
 end if;
 execute 'select public.accept_eylo_team_invite($1)' into accepted using 'a0000000-0000-4000-8000-000000000003'::uuid;
 execute 'select public.accept_eylo_team_invite($1)' into retry using 'a0000000-0000-4000-8000-000000000003'::uuid;
 perform pg_temp.verify_products(accepted->'invite'->>'status'='joined' and retry->'invite'->>'status'='joined','invite acceptance is atomic and idempotent');
 perform pg_temp.verify_products((select status='joined' from eylo_team_invites where id='a0000000-0000-4000-8000-000000000003'),'invite consumed atomically');
end$$;
do $$declare n int;begin begin
 update eylo_team_members set role='admin' where user_id=auth.uid();
 get diagnostics n=row_count;
 if n<>0 then raise exception 'Member self role change accepted';end if;
 exception when insufficient_privilege then null;end;end$$;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
do $$declare changed jsonb;result jsonb;begin
 if to_regprocedure('public.set_eylo_team_member_role(uuid,uuid,text)') is null
    or to_regprocedure('public.remove_eylo_team_member(uuid,uuid)') is null then
   raise notice 'SKIP atomic team administration assertions: RPCs are not part of this curated restoration schema';
   return;
 end if;
 execute 'select public.set_eylo_team_member_role($1,$2,$3)' into changed
   using 'a0000000-0000-4000-8000-000000000001'::uuid,'00000000-0000-0000-0000-000000000002'::uuid,'admin';
 perform pg_temp.verify_products(changed->>'role'='admin','owner may assign admin');
 execute 'select public.remove_eylo_team_member($1,$2)' into result
   using 'a0000000-0000-4000-8000-000000000001'::uuid,'00000000-0000-0000-0000-000000000002'::uuid;
 perform pg_temp.verify_products(result->>'removed'='true','team owner removes the selected membership');
end$$;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
do $$begin
 if to_regprocedure('public.remove_eylo_team_member(uuid,uuid)') is null then
   raise notice 'SKIP post-removal visibility assertion: RPC is not part of this curated restoration schema';
 else
   perform pg_temp.verify_products((select count(*)=0 from eylo_teams),'removed member loses team metadata');
 end if;
end$$;
do $$begin begin insert into eylo_team_members(team_id,user_id) values('a0000000-0000-4000-8000-000000000001',auth.uid());raise exception 'Consumed invite restored revoked membership';exception when insufficient_privilege then null;end;end$$;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
\if :submission_rpc_present
do $$declare first jsonb; retried jsonb; begin
 first := public.submit_supervision_snapshot('a0000000-0000-4000-8000-000000000040','00000000-0000-0000-0000-000000000002','Retry receipt fixture','Exact shared content');
 retried := public.submit_supervision_snapshot('a0000000-0000-4000-8000-000000000040','00000000-0000-0000-0000-000000000002','Retry receipt fixture','Exact shared content');
 if first->>'id' is distinct from retried->>'id' then raise exception 'Idempotent supervision retry created another snapshot'; end if;
 if first->>'user_id' is distinct from auth.uid()::text or first->>'request_id' is distinct from 'a0000000-0000-4000-8000-000000000040' then raise exception 'Supervision snapshot did not persist authenticated ownership and request identity'; end if;
 begin
   perform public.submit_supervision_snapshot('a0000000-0000-4000-8000-000000000040','00000000-0000-0000-0000-000000000002','Retry receipt fixture','Conflicting shared content');
   raise exception 'Conflicting supervision retry unexpectedly succeeded';
 exception when invalid_parameter_value then null; end;
 begin
   perform public.submit_supervision_snapshot('a0000000-0000-4000-8000-000000000041','00000000-0000-0000-0000-000000000003','Unauthorized reviewer fixture','Must not be persisted');
   raise exception 'Unconnected supervision reviewer unexpectedly succeeded';
 exception when insufficient_privilege then null; end;
 if (select count(*) from eylo_peer_submissions where user_id=auth.uid() and request_id='a0000000-0000-4000-8000-000000000040') <> 1 then raise exception 'Supervision retry/conflict handling produced duplicate request rows'; end if;
end$$;
delete from eylo_peer_submissions where request_id in ('a0000000-0000-4000-8000-000000000040','a0000000-0000-4000-8000-000000000041');
\endif
insert into eylo_peer_submissions(id,user_id,reviewer_id,title,content) values('a0000000-0000-4000-8000-000000000005',auth.uid(),'00000000-0000-0000-0000-000000000002','Deliberate shared snapshot','Only this supplied manuscript text is shared');
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
insert into eylo_peer_reviews(id,user_id,submission_id,summary) values('a0000000-0000-4000-8000-000000000006',auth.uid(),'a0000000-0000-4000-8000-000000000005','Private reviewer draft');
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
select pg_temp.verify_products((select count(*)=0 from eylo_peer_reviews),'author cannot read reviewer draft');
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
update eylo_peer_reviews set summary='Submitted considered review',status='submitted' where id='a0000000-0000-4000-8000-000000000006';
do $$declare n int;begin update eylo_peer_reviews set summary='Changed after submit' where id='a0000000-0000-4000-8000-000000000006';get diagnostics n=row_count;if n<>0 then raise exception 'Final review mutation accepted';end if;end$$;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
select pg_temp.verify_products((select summary='Submitted considered review' from eylo_peer_reviews),'author sees submitted review');
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000003';
select pg_temp.verify_products((select count(*)=0 from eylo_peer_submissions),'outsider cannot read shared manuscript');
select pg_temp.verify_products((select count(*)=0 from eylo_peer_reviews),'outsider cannot read reviews');
-- The curated restoration bundle predates the forward-only hardening migration.
-- Canonical fresh and legacy replay both exercise these assertions.
reset role;
select exists(select 1 from information_schema.columns where table_schema='public' and table_name='eylo_peer_submissions' and column_name='authorization_connection_id') as peer_hardening_present \gset
set role authenticated;
\if :peer_hardening_present
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
do $$begin
 begin insert into eylo_peer_submissions(user_id,reviewer_id,title,content)
 values(auth.uid(),'00000000-0000-0000-0000-000000000002','EYLO Supervision · v2 · Chapter α','Invalid first revision');
 raise exception 'First supervision revision accepted a number greater than one';
 exception when serialization_failure then null; end;
end$$;
insert into eylo_peer_submissions(id,user_id,reviewer_id,title,content) values
('a0000000-0000-4000-8000-000000000031',auth.uid(),'00000000-0000-0000-0000-000000000002','EYLO Supervision · v1 · Chapter α','First revision'),
('a0000000-0000-4000-8000-000000000032',auth.uid(),'00000000-0000-0000-0000-000000000002','EYLO Supervision · v2 · Chapter α','Second revision');
do $$begin
 begin insert into eylo_peer_submissions(user_id,reviewer_id,title,content)
 values(auth.uid(),'00000000-0000-0000-0000-000000000002','EYLO Supervision · v2 · chapter α','Stale competing revision');
 raise exception 'Duplicate revision accepted'; exception when serialization_failure then null; end;
end$$;
delete from eylo_peer_submissions where id='a0000000-0000-4000-8000-000000000032';
insert into eylo_peer_submissions(id,user_id,reviewer_id,title,content) values
('a0000000-0000-4000-8000-000000000035',auth.uid(),'00000000-0000-0000-0000-000000000002','EYLO Supervision · v3 · Chapter α','Recovered next revision after deleting v2');
-- Verify the private counter with the disposable harness role, not the client.
do $$begin
 begin perform last_version from private.eylo_supervision_revision_counters;
 raise exception 'Authenticated client read private revision counter';
 exception when insufficient_privilege then null; end;
end$$;
reset role;
select pg_temp.verify_products((select last_version=3 from private.eylo_supervision_revision_counters where author_id='00000000-0000-0000-0000-000000000001' and reviewer_id='00000000-0000-0000-0000-000000000002' and manuscript_key='chapter α'),'deleted revision number is not reused');
set role authenticated;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
insert into eylo_peer_reviews(id,user_id,submission_id,summary) values('a0000000-0000-4000-8000-000000000033',auth.uid(),'a0000000-0000-4000-8000-000000000031','Private draft');
update eylo_connections set status='disconnected' where id='a0000000-0000-4000-8000-000000000002';
select pg_temp.verify_products((select count(*)=0 from eylo_peer_submissions),'disconnected reviewer cannot read manuscripts');
do $$declare n integer;begin
 update eylo_peer_reviews set summary='Unauthorized edit' where id='a0000000-0000-4000-8000-000000000033';
 get diagnostics n=row_count;
 if n<>0 then raise exception 'Revoked draft update accepted'; end if;
 begin insert into eylo_peer_reviews(user_id,submission_id,summary) values(auth.uid(),'a0000000-0000-4000-8000-000000000032','Unauthorized review');
 raise exception 'Revoked review insert accepted'; exception when insufficient_privilege then null; end;
end$$;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
select pg_temp.verify_products((select count(*)=3 from eylo_peer_submissions),'author retains manuscript history');
select pg_temp.verify_products((select count(*)=1 from eylo_peer_reviews),'author retains submitted feedback but not private drafts');
\echo DATABASE_STAGE: collaboration-complete
insert into eylo_connections(id,user_id,recipient_id) values('a0000000-0000-4000-8000-000000000034',auth.uid(),'00000000-0000-0000-0000-000000000002');
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
update eylo_connections set status='accepted' where id='a0000000-0000-4000-8000-000000000034';
select pg_temp.verify_products((select count(*)=0 from eylo_peer_submissions),'reconnection does not resurrect old grants');
\endif

set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
set request.jwt.claims='{"user_metadata":{"eylo_role":"admin"}}';
do $$declare n int;begin update eylo_feedback set status='closed' where id='a0000000-0000-4000-8000-000000000010';get diagnostics n=row_count;if n<>0 then raise exception 'User metadata granted admin';end if;end$$;
set request.jwt.claims='{"app_metadata":{"eylo_role":"admin"}}';
select pg_temp.verify_products(not private.eylo_is_admin(),'untrusted or stale JWT role alone cannot grant admin');
reset role;
update auth.users set raw_app_meta_data='{"eylo_role":"admin"}' where id='00000000-0000-0000-0000-000000000001';
insert into auth.sessions(id,user_id) values('a0000000-0000-4000-8000-000000000009','00000000-0000-0000-0000-000000000001');
set role authenticated;
set request.jwt.claims='{"session_id":"a0000000-0000-4000-8000-000000000009","app_metadata":{"eylo_role":"admin"}}';
update eylo_feedback set status='triaged' where id='a0000000-0000-4000-8000-000000000010';
select pg_temp.verify_products((select status='triaged' from eylo_feedback where id='a0000000-0000-4000-8000-000000000010'),'trusted app metadata permits triage');
reset role;
update auth.users set raw_app_meta_data='{}' where id='00000000-0000-0000-0000-000000000001';
set role authenticated;
select pg_temp.verify_products(not private.eylo_is_admin(),'revoked admin denied despite stale admin JWT');
reset role;
update auth.users set raw_app_meta_data='{"eylo_role":"admin"}' where id='00000000-0000-0000-0000-000000000001';
delete from auth.sessions where id='a0000000-0000-4000-8000-000000000009';
set role authenticated;
select pg_temp.verify_products(not private.eylo_is_admin(),'revoked session cannot retain admin access');
reset role;
update auth.users set raw_app_meta_data='{}' where id='00000000-0000-0000-0000-000000000001';
set role authenticated;
set request.jwt.claims='{}';
insert into projects(id,user_id,data) values('a0000000-0000-4000-8000-000000000020',auth.uid(),'{"title":"Product source","product_workbench":{"workflows":{"version":1,"records":[{"id":"a0000000-0000-4000-8000-000000000021","steps":"Review sources\nWrite methods"}]},"studio":{"version":1,"records":[{"id":"a0000000-0000-4000-8000-000000000022","title":"User brief","content":"Authored content"}]},"conferences":{"version":1,"records":[{"id":"a0000000-0000-4000-8000-000000000023","title":"Supplied conference","deadline":"2026-12-01"}]}}}');
do $$declare baseline timestamptz;first_run jsonb;second_run jsonb;n int;begin
 select updated_date into baseline from projects where id='a0000000-0000-4000-8000-000000000020';
 first_run=run_project_task_workflow('a0000000-0000-4000-8000-000000000020','a0000000-0000-4000-8000-000000000021','a0000000-0000-4000-8000-000000000024',baseline);
 second_run=run_project_task_workflow('a0000000-0000-4000-8000-000000000020','a0000000-0000-4000-8000-000000000021','a0000000-0000-4000-8000-000000000024',baseline);
 if first_run<>second_run or jsonb_array_length(first_run->'task_ids')<>2 then raise exception 'Workflow replay failed';end if;
 select count(*) into n from life_tasks where data->>'project_id'='a0000000-0000-4000-8000-000000000020';if n<>2 then raise exception 'Workflow created duplicate tasks';end if;
 begin perform run_project_task_workflow('a0000000-0000-4000-8000-000000000020','a0000000-0000-4000-8000-000000000099','a0000000-0000-4000-8000-000000000024',baseline);raise exception 'Conflicting run accepted';exception when raise_exception then if sqlerrm='Conflicting run accepted' then raise;end if;end;
end$$;
do $$declare baseline timestamptz;result jsonb;begin
 select updated_date into baseline from projects where id='a0000000-0000-4000-8000-000000000020';
 result=materialize_workbench_record('a0000000-0000-4000-8000-000000000020','studio','a0000000-0000-4000-8000-000000000022','a0000000-0000-4000-8000-000000000025',baseline);
 if result<>materialize_workbench_record('a0000000-0000-4000-8000-000000000020','studio','a0000000-0000-4000-8000-000000000022','a0000000-0000-4000-8000-000000000025',baseline) then raise exception 'Note materialization replay failed';end if;
 select updated_date into baseline from projects where id='a0000000-0000-4000-8000-000000000020';
 perform materialize_workbench_record('a0000000-0000-4000-8000-000000000020','conferences','a0000000-0000-4000-8000-000000000023','a0000000-0000-4000-8000-000000000026',baseline);
end$$;
select pg_temp.verify_products((select data->>'content'='Authored content' from notes where id='a0000000-0000-4000-8000-000000000025'),'Studio uses canonical Notes');
select pg_temp.verify_products((select(data->>'all_day')::boolean from calendar_events where id='a0000000-0000-4000-8000-000000000026'),'conference uses canonical all-day Calendar');
\echo DATABASE_STAGE: workbench-complete
select save_authored_tool_note('a0000000-0000-4000-8000-000000000027','Reviewed translation','Supplied text');
select save_authored_tool_note('a0000000-0000-4000-8000-000000000027','Reviewed translation','Supplied text');
select pg_temp.verify_products((select count(*)=1 from notes where id='a0000000-0000-4000-8000-000000000027'),'translation retry creates one Note');
insert into eylo_api_tokens(id,user_id,name,token_hash,project_ids,expires_at) values('a0000000-0000-4000-8000-000000000028',auth.uid(),'Scoped key',repeat('a',64),array['a0000000-0000-4000-8000-000000000020'::uuid],now()+interval '1 day');
\echo DATABASE_STAGE: developer-api-start
do $$begin begin insert into eylo_api_tokens(user_id,name,token_hash,project_ids,expires_at) values(auth.uid(),'Wrong scope',repeat('b',64),array['a0000000-0000-4000-8000-000000000099'::uuid],now()+interval '1 day');raise exception 'Unowned token scope accepted';exception when insufficient_privilege then null;end;end$$;
set role service_role;
select pg_temp.verify_products((select count(*)=1 from lookup_developer_token(repeat('a',64))),'active scoped credential resolves');
reset role;
update auth.users set banned_until=now()+interval '1 hour' where id='00000000-0000-0000-0000-000000000001';
set role service_role;
select pg_temp.verify_products((select count(*)=0 from lookup_developer_token(repeat('a',64))),'banned account cannot use scoped credential');
reset role;
update auth.users set banned_until=null where id='00000000-0000-0000-0000-000000000001';
set role authenticated;
update eylo_api_tokens set revoked_at=now() where id='a0000000-0000-4000-8000-000000000028';
select pg_temp.verify_products((select revoked_at is not null from eylo_api_tokens where id='a0000000-0000-4000-8000-000000000028'),'owner revokes token');
\echo DATABASE_STAGE: developer-api-complete
do $$declare i int;begin for i in 1..20 loop insert into eylo_community_posts(user_id,body) values(auth.uid(),'Deliberately public fixture post');end loop;begin insert into eylo_community_posts(user_id,body) values(auth.uid(),'Over budget');raise exception 'Publish quota failed';exception when program_limit_exceeded then null;end;end$$;
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000003';
select pg_temp.verify_products((select count(*)=20 from eylo_community_posts),'community publication is deliberately visible to authenticated members');
select pg_temp.verify_products((select count(*)=0 from eylo_api_tokens),'personal token metadata stays private');
do $$begin begin perform run_project_task_workflow('a0000000-0000-4000-8000-000000000020','a0000000-0000-4000-8000-000000000021',gen_random_uuid(),now());raise exception 'Outsider ran workflow';exception when insufficient_privilege then null;end;end$$;
reset role;
select pg_temp.verify_products(not has_function_privilege('anon','public.run_project_task_workflow(uuid,uuid,uuid,timestamptz)','execute'),'anonymous cannot run workflows');
select pg_temp.verify_products(not has_function_privilege('anon','private.eylo_team_member(uuid)','execute'),'private membership helper not anonymous');

select pg_temp.verify_products(not has_function_privilege('authenticated','public.lookup_developer_token(text)','execute'),'credential lookup is server-only');
\echo DATABASE_STAGE: community-complete

\echo DATABASE_STAGE: workflow-budget-start
set role authenticated;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
do $$declare i int;result jsonb;baseline timestamptz;begin
 for i in 1..19 loop perform private.consume_product_action_budget('workflow');end loop;
 select updated_date into baseline from projects where id='a0000000-0000-4000-8000-000000000020';
 result=run_project_task_workflow('a0000000-0000-4000-8000-000000000020','a0000000-0000-4000-8000-000000000021','a0000000-0000-4000-8000-000000000024',baseline);
 if jsonb_array_length(result->'task_ids')<>2 then raise exception 'Replay consumed new quota or lost results';end if;
 begin perform run_project_task_workflow('a0000000-0000-4000-8000-000000000020','a0000000-0000-4000-8000-000000000021',gen_random_uuid(),baseline);raise exception 'Bulk workflow budget failed';exception when program_limit_exceeded then null;end;
end$$;
reset role;
\echo DATABASE_STAGE: workflow-budget-complete
set role authenticated;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
\echo DATABASE_STAGE: community-delete-start
delete from eylo_community_posts where user_id=auth.uid();
do $$begin begin insert into eylo_community_posts(user_id,body) values(auth.uid(),'Deletion must not refund publishing quota');raise exception 'Deleted posts refunded daily quota';exception when program_limit_exceeded then null;end;end$$;
reset role;

\echo DATABASE_STAGE: complete-products-complete
