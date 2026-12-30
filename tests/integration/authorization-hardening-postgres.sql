begin;
insert into auth.users(id) values ('c1c1c1c1-0000-4000-8000-000000000001'),('c2c2c2c2-0000-4000-8000-000000000002'),('c3c3c3c3-0000-4000-8000-000000000003');
insert into public.eylo_directory(user_id,display_name,visible) values ('c2c2c2c2-0000-4000-8000-000000000002','B',true),('c3c3c3c3-0000-4000-8000-000000000003','C',true);
set local role authenticated;
set local request.jwt.claim.sub = 'c1c1c1c1-0000-4000-8000-000000000001';
insert into public.eylo_teams(id,user_id,name) values ('c6666666-0000-4000-8000-000000000001',auth.uid(),'T');
insert into public.eylo_team_invites(id,team_id,user_id,recipient_id) values
 ('c7777777-0000-4000-8000-000000000001','c6666666-0000-4000-8000-000000000001',auth.uid(),'c2c2c2c2-0000-4000-8000-000000000002'),
 ('c7777777-0000-4000-8000-000000000003','c6666666-0000-4000-8000-000000000001',auth.uid(),'c3c3c3c3-0000-4000-8000-000000000003');
set local request.jwt.claim.sub = 'c2c2c2c2-0000-4000-8000-000000000002';
select public.accept_eylo_team_invite('c7777777-0000-4000-8000-000000000001');
set local request.jwt.claim.sub = 'c3c3c3c3-0000-4000-8000-000000000003';
select public.accept_eylo_team_invite('c7777777-0000-4000-8000-000000000003');
set local request.jwt.claim.sub = 'c1c1c1c1-0000-4000-8000-000000000001';
select public.set_eylo_team_member_role('c6666666-0000-4000-8000-000000000001','c2c2c2c2-0000-4000-8000-000000000002','admin');
insert into public.eylo_team_invites(id,team_id,user_id,recipient_id) values
 ('c7777777-0000-4000-8000-000000000002','c6666666-0000-4000-8000-000000000001',auth.uid(),'c2c2c2c2-0000-4000-8000-000000000002');
-- An admin cannot manage other members.
set local request.jwt.claim.sub = 'c2c2c2c2-0000-4000-8000-000000000002';
do $$ begin
  begin perform public.remove_eylo_team_member('c6666666-0000-4000-8000-000000000001','c3c3c3c3-0000-4000-8000-000000000003');
    raise exception 'admin removed a member'; exception when insufficient_privilege then null; end;
  begin perform public.set_eylo_team_member_role('c6666666-0000-4000-8000-000000000001','c3c3c3c3-0000-4000-8000-000000000003','admin');
    raise exception 'admin changed a role'; exception when insufficient_privilege then null; end;
end $$;
-- A removed member cannot rejoin through an older invite.
set local request.jwt.claim.sub = 'c1c1c1c1-0000-4000-8000-000000000001';
select public.remove_eylo_team_member('c6666666-0000-4000-8000-000000000001','c2c2c2c2-0000-4000-8000-000000000002');
set local request.jwt.claim.sub = 'c2c2c2c2-0000-4000-8000-000000000002';
do $$ begin
  begin perform public.accept_eylo_team_invite('c7777777-0000-4000-8000-000000000002'); exception when others then null; end;
end $$;
reset role;
do $$ begin
  if exists (select 1 from public.eylo_team_members where team_id='c6666666-0000-4000-8000-000000000001' and user_id='c2c2c2c2-0000-4000-8000-000000000002')
    then raise exception 'removed member rejoined'; end if;
  if has_table_privilege('anon','public.notes','truncate') or has_table_privilege('authenticated','public.notes','truncate')
    then raise exception 'truncate still granted'; end if;
end $$;
-- A deletion-locked account is stopped even inside SECURITY DEFINER functions.
insert into private.account_deletion_jobs(id,user_id) values (gen_random_uuid(),'c3c3c3c3-0000-4000-8000-000000000003');
set local role authenticated;
set local request.jwt.claim.sub = 'c3c3c3c3-0000-4000-8000-000000000003';
do $$ begin
  begin perform public.create_research_project_with_papers('Locked','goal','analysis','[{"paper_id":"p1","title":"P"}]'::jsonb);
    raise exception 'locked account created a project'; exception when insufficient_privilege then null; end;
  begin perform public.remove_eylo_team_member('c6666666-0000-4000-8000-000000000001','c3c3c3c3-0000-4000-8000-000000000003');
    raise exception 'locked account changed membership'; exception when insufficient_privilege then null; end;
end $$;
rollback;

-- Team creation through the Data API uses INSERT ... RETURNING, which also applies teams_read.
begin;
select set_config('request.jwt.claim.sub', (select id::text from auth.users limit 1), true);
set local role authenticated;
insert into public.eylo_teams(user_id, name) values (auth.uid(), 'Returned team') returning id;
rollback;
