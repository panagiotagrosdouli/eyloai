create function pg_temp.verify_products(ok boolean,message text) returns void language plpgsql as $$begin if ok is distinct from true then raise exception 'Product assertion failed: %',message;end if;end$$;
insert into auth.users(id) values('00000000-0000-4000-8000-000000000003') on conflict do nothing;
set role authenticated;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
insert into eylo_directory(user_id,display_name,visible) values(auth.uid(),'A public display',true);
insert into eylo_teams(id,user_id,name) values('a0000000-0000-4000-8000-000000000001',auth.uid(),'Private team');
insert into life_tasks(id,user_id,data) values(
 'a0000000-0000-4000-8000-000000000031',auth.uid(),
 jsonb_build_object('title','Daily research log','description','','status','todo','priority','normal','recurrence','daily','due_date','2026-11-30','area','research','kind','habit')
);
do $$declare baseline timestamptz;first_run jsonb;replay jsonb;begin
 select updated_date into baseline from life_tasks where id='a0000000-0000-4000-8000-000000000031';
 first_run=public.complete_life_task_occurrence('a0000000-0000-4000-8000-000000000031',baseline);
 replay=public.complete_life_task_occurrence('a0000000-0000-4000-8000-000000000031',baseline);
 if first_run->>'status' is distinct from 'completed'
    or first_run->'task'->'data'->>'status' is distinct from 'done'
    or first_run->'occurrence'->'data'->>'due_date' is distinct from '2026-12-01'
    or replay->'occurrence'->>'id' is distinct from first_run->'occurrence'->>'id'
    or replay->>'replayed' is distinct from 'true' then raise exception 'Atomic recurring task receipt failed';end if;
end$$;
select pg_temp.verify_products((select count(*)=1 from life_tasks where user_id=auth.uid() and data->>'recurrence_parent_id'='a0000000-0000-4000-8000-000000000031' and data->>'recurrence_instance_date'='2026-12-01'),'recurrence retry creates one next task');
insert into life_tasks(id,user_id,data) values(
 'a0000000-0000-4000-8000-000000000033',auth.uid(),
 jsonb_build_object('title','Version guarded task','description','','status','todo','priority','normal','recurrence','daily','due_date','2026-11-30','area','research','kind','task')
);
do $$begin begin perform public.complete_life_task_occurrence('a0000000-0000-4000-8000-000000000033','2000-01-01T00:00:00Z'::timestamptz);raise exception 'Stale task version accepted';exception when serialization_failure then null;end;end$$;
select pg_temp.verify_products((select data->>'status'='todo' from life_tasks where id='a0000000-0000-4000-8000-000000000033'),'stale task version leaves current occurrence unchanged');
select pg_temp.verify_products((select count(*)=0 from life_tasks where user_id=auth.uid() and data->>'recurrence_parent_id'='a0000000-0000-4000-8000-000000000033'),'stale task version schedules no next occurrence');
insert into life_tasks(id,user_id,data) values(
 'a0000000-0000-4000-8000-000000000032',auth.uid(),
 jsonb_build_object('title','Monthly review','description','','status','todo','priority','normal','recurrence','monthly','due_date','2026-01-31','area','research','kind','task')
);
do $$declare baseline timestamptz;result jsonb;begin
 select updated_date into baseline from life_tasks where id='a0000000-0000-4000-8000-000000000032';
 result=public.complete_life_task_occurrence('a0000000-0000-4000-8000-000000000032',baseline);
 if result->'occurrence'->'data'->>'due_date' is distinct from '2026-02-28' then raise exception 'Month-end recurrence did not clamp';end if;
end$$;
insert into eylo_feedback(id,user_id,category,body) values('a0000000-0000-4000-8000-000000000010',auth.uid(),'bug','Private A feedback');
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
insert into eylo_directory(user_id,display_name,visible) values(auth.uid(),'B public display',true);
do $$begin begin perform public.complete_life_task_occurrence('a0000000-0000-4000-8000-000000000031',now());raise exception 'Cross-account task completion accepted';exception when insufficient_privilege then null;end;end$$;
select pg_temp.verify_products((select count(*)=0 from eylo_teams),'uninvited B cannot read team');
select pg_temp.verify_products((select count(*)=0 from eylo_feedback),'B cannot read A feedback');
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
insert into eylo_connections(id,user_id,recipient_id) values('a0000000-0000-4000-8000-000000000002',auth.uid(),'00000000-0000-0000-0000-000000000002');
insert into eylo_team_invites(id,team_id,user_id,recipient_id) values('a0000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-000000000001',auth.uid(),'00000000-0000-0000-0000-000000000002');
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
select pg_temp.verify_products((select count(*)=1 from eylo_teams),'pending invite reveals only team metadata');
update eylo_connections set status='accepted' where id='a0000000-0000-4000-8000-000000000002';
do $$begin begin insert into eylo_team_members(team_id,user_id,role) values('a0000000-0000-4000-8000-000000000001',auth.uid(),'admin');raise exception 'Self promotion accepted';exception when insufficient_privilege then null;end;end$$;
do $$declare receipt jsonb;replay jsonb;begin
 receipt=public.accept_team_invitation('a0000000-0000-4000-8000-000000000003');
 if receipt->>'status' is distinct from 'joined' or receipt->>'invite_id' is distinct from 'a0000000-0000-4000-8000-000000000003' or receipt->>'team_id' is distinct from 'a0000000-0000-4000-8000-000000000001' or receipt->>'replayed' is distinct from 'false' then raise exception 'Atomic invite receipt is invalid';end if;
 replay=public.accept_team_invitation('a0000000-0000-4000-8000-000000000003');
 if replay->>'status' is distinct from 'joined' or replay->>'member_id' is distinct from receipt->>'member_id' or replay->>'replayed' is distinct from 'true' then raise exception 'Invite replay receipt is invalid';end if;
end$$;
select pg_temp.verify_products((select status='joined' from eylo_team_invites where id='a0000000-0000-4000-8000-000000000003'),'invite consumed atomically');
select pg_temp.verify_products((select count(*)=1 from eylo_team_members where team_id='a0000000-0000-4000-8000-000000000001' and user_id=auth.uid()),'atomic invite creates exactly one membership');
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
insert into eylo_team_invites(id,team_id,user_id,recipient_id) values('a0000000-0000-4000-8000-000000000030','a0000000-0000-4000-8000-000000000001',auth.uid(),'00000000-0000-0000-0000-000000000002');
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
do $$declare receipt jsonb;begin
 receipt=public.accept_team_invitation('a0000000-0000-4000-8000-000000000030');
 if receipt->>'status' is distinct from 'joined' or receipt->>'replayed' is distinct from 'true'
    or receipt->>'member_id' is distinct from (select id::text from eylo_team_members where team_id='a0000000-0000-4000-8000-000000000001' and user_id=auth.uid()) then raise exception 'Existing-member invitation receipt is invalid';end if;
end$$;
select pg_temp.verify_products((select status='joined' from eylo_team_invites where id='a0000000-0000-4000-8000-000000000030'),'redundant invite is consumed idempotently');
select pg_temp.verify_products((select count(*)=1 from eylo_team_members where team_id='a0000000-0000-4000-8000-000000000001' and user_id=auth.uid()),'redundant invite creates no duplicate membership');
do $$declare n int;begin update eylo_team_members set role='admin' where user_id=auth.uid();get diagnostics n=row_count;if n<>0 then raise exception 'Member self role change accepted';end if;end$$;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
update eylo_team_members set role='admin' where team_id='a0000000-0000-4000-8000-000000000001' and user_id='00000000-0000-0000-0000-000000000002';
select pg_temp.verify_products((select role='admin' from eylo_team_members where team_id='a0000000-0000-4000-8000-000000000001' and user_id='00000000-0000-0000-0000-000000000002'),'owner may assign admin');
delete from eylo_team_members where team_id='a0000000-0000-4000-8000-000000000001' and user_id='00000000-0000-0000-0000-000000000002';
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002';
select pg_temp.verify_products((select count(*)=0 from eylo_teams),'removed member loses team metadata');
do $$begin begin insert into eylo_team_members(team_id,user_id) values('a0000000-0000-4000-8000-000000000001',auth.uid());raise exception 'Consumed invite restored revoked membership';exception when insufficient_privilege then null;end;end$$;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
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
select save_authored_tool_note('a0000000-0000-4000-8000-000000000027','Reviewed translation','Supplied text');
select save_authored_tool_note('a0000000-0000-4000-8000-000000000027','Reviewed translation','Supplied text');
select pg_temp.verify_products((select count(*)=1 from notes where id='a0000000-0000-4000-8000-000000000027'),'translation retry creates one Note');
insert into eylo_api_tokens(id,user_id,name,token_hash,project_ids,expires_at) values('a0000000-0000-4000-8000-000000000028',auth.uid(),'Scoped key',repeat('a',64),array['a0000000-0000-4000-8000-000000000020'::uuid],now()+interval '1 day');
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
do $$declare i int;begin for i in 1..20 loop insert into eylo_community_posts(user_id,body) values(auth.uid(),'Deliberately public fixture post');end loop;begin insert into eylo_community_posts(user_id,body) values(auth.uid(),'Over budget');raise exception 'Publish quota failed';exception when program_limit_exceeded then null;end;end$$;
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000003';
select pg_temp.verify_products((select count(*)=20 from eylo_community_posts),'community publication is deliberately visible to authenticated members');
select pg_temp.verify_products((select count(*)=0 from eylo_api_tokens),'personal token metadata stays private');
do $$begin begin perform run_project_task_workflow('a0000000-0000-4000-8000-000000000020','a0000000-0000-4000-8000-000000000021',gen_random_uuid(),now());raise exception 'Outsider ran workflow';exception when insufficient_privilege then null;end;end$$;
reset role;
select pg_temp.verify_products(not has_function_privilege('anon','public.run_project_task_workflow(uuid,uuid,uuid,timestamptz)','execute'),'anonymous cannot run workflows');
select pg_temp.verify_products(not has_function_privilege('anon','private.eylo_team_member(uuid)','execute'),'private membership helper not anonymous');
select pg_temp.verify_products(not has_function_privilege('anon','public.accept_team_invitation(uuid)','execute'),'anonymous cannot accept team invitations');
select pg_temp.verify_products(not has_function_privilege('anon','public.complete_life_task_occurrence(uuid,timestamptz)','execute'),'anonymous cannot complete private tasks');

select pg_temp.verify_products(not has_function_privilege('authenticated','public.lookup_developer_token(text)','execute'),'credential lookup is server-only');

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
set role authenticated;
set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001';
delete from eylo_community_posts where user_id=auth.uid();
do $$begin begin insert into eylo_community_posts(user_id,body) values(auth.uid(),'Deletion must not refund publishing quota');raise exception 'Deleted posts refunded daily quota';exception when program_limit_exceeded then null;end;end$$;
reset role;
