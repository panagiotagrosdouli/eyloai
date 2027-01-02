-- Owner, editor, commenter, viewer and a stranger against the real policies.
begin;
insert into auth.users(id) values ('d1000000-0000-4000-8000-000000000001'),('d2000000-0000-4000-8000-000000000002'),('d3000000-0000-4000-8000-000000000003'),('d4000000-0000-4000-8000-000000000004'),('d5000000-0000-4000-8000-000000000005');
insert into public.eylo_directory(user_id,display_name,visible) select id,'Member',true from auth.users where id::text like 'd_000000-%';
set local role authenticated;
set local request.jwt.claim.sub = 'd1000000-0000-4000-8000-000000000001';
insert into public.eylo_connections(user_id,recipient_id) values (auth.uid(),'d2000000-0000-4000-8000-000000000002');
set local request.jwt.claim.sub = 'd1000000-0000-4000-8000-000000000001';
insert into public.eylo_connections(user_id,recipient_id) values (auth.uid(),'d3000000-0000-4000-8000-000000000003');
set local request.jwt.claim.sub = 'd1000000-0000-4000-8000-000000000001';
insert into public.eylo_connections(user_id,recipient_id) values (auth.uid(),'d4000000-0000-4000-8000-000000000004');
set local request.jwt.claim.sub = 'd1000000-0000-4000-8000-000000000001';
insert into public.eylo_connections(user_id,recipient_id) values (auth.uid(),'d5000000-0000-4000-8000-000000000005');
set local request.jwt.claim.sub = 'd2000000-0000-4000-8000-000000000002';
update public.eylo_connections set status='accepted' where recipient_id=auth.uid();
set local request.jwt.claim.sub = 'd3000000-0000-4000-8000-000000000003';
update public.eylo_connections set status='accepted' where recipient_id=auth.uid();
set local request.jwt.claim.sub = 'd4000000-0000-4000-8000-000000000004';
update public.eylo_connections set status='accepted' where recipient_id=auth.uid();
reset role;
create temp table made(id uuid, comment_id uuid); grant all on made to authenticated;
set local role authenticated;
set local request.jwt.claim.sub = 'd1000000-0000-4000-8000-000000000001';
insert into made(id) select id from public.create_shared_document('Draft','First text');
select public.share_document((select id from made),'d2000000-0000-4000-8000-000000000002','editor');
select public.share_document((select id from made),'d3000000-0000-4000-8000-000000000003','commenter');
select public.share_document((select id from made),'d4000000-0000-4000-8000-000000000004','viewer');
do $$ begin
  begin perform public.share_document((select id from made),'d5000000-0000-4000-8000-000000000005','editor'); raise exception 'shared without an accepted connection'; exception when insufficient_privilege then null; end;
  begin perform public.share_document((select id from made),'d1000000-0000-4000-8000-000000000001','editor'); raise exception 'owner demoted'; exception when invalid_parameter_value then null; end;
  begin update public.shared_documents set body='direct'; raise exception 'direct write allowed'; exception when insufficient_privilege then null; end;
  begin insert into public.shared_document_members(document_id,user_id,role) select id,'d5000000-0000-4000-8000-000000000005','editor' from made; raise exception 'direct membership allowed'; exception when insufficient_privilege then null; end;
end $$;

-- The editor saves; a save from the old version is refused and changes nothing.
set local request.jwt.claim.sub = 'd2000000-0000-4000-8000-000000000002';
do $$ declare saved public.shared_documents; begin
  select * into saved from public.save_shared_document((select id from made),1,'Draft','Second text');
  if saved.version <> 2 then raise exception 'version did not advance'; end if;
  begin perform public.save_shared_document((select id from made),1,'Draft','Lost update'); raise exception 'stale save accepted'; exception when serialization_failure then null; end;
  if (select body from public.shared_documents where id=(select id from made)) <> 'Second text' then raise exception 'text was overwritten'; end if;
  begin perform public.share_document((select id from made),'d3000000-0000-4000-8000-000000000003','editor'); raise exception 'editor shared'; exception when insufficient_privilege then null; end;
  delete from public.shared_documents; if not exists(select 1 from public.shared_documents) then raise exception 'editor deleted the document'; end if;
  delete from public.shared_document_members where user_id='d3000000-0000-4000-8000-000000000003';
  if not exists(select 1 from public.shared_document_members where user_id='d3000000-0000-4000-8000-000000000003') then raise exception 'editor removed a member'; end if;
end $$;
do $$ begin if (select count(*) from public.shared_document_versions) <> 2 then raise exception 'history is incomplete'; end if;
  begin update public.shared_document_versions set body='x'; raise exception 'history was rewritten'; exception when insufficient_privilege then null; end; end $$;

-- The commenter comments and closes only their own thread; they cannot edit.
set local request.jwt.claim.sub = 'd3000000-0000-4000-8000-000000000003';
update made set comment_id=(select id from public.add_shared_document_comment((select id from made),'Please check','Second'));
do $$ begin
  begin perform public.save_shared_document((select id from made),2,'Draft','No'); raise exception 'commenter edited'; exception when insufficient_privilege then null; end;
  perform public.resolve_shared_document_comment((select comment_id from made),true);
  perform public.resolve_shared_document_comment((select comment_id from made),false);
end $$;
set local request.jwt.claim.sub = 'd2000000-0000-4000-8000-000000000002';
select public.add_shared_document_comment((select id from made),'Reply','',(select comment_id from made));
set local request.jwt.claim.sub = 'd3000000-0000-4000-8000-000000000003';
do $$ declare reply uuid; begin
  select id into reply from public.shared_document_comments where parent_id is not null;
  begin perform public.add_shared_document_comment((select id from made),'Nested','',reply); raise exception 'nested reply'; exception when invalid_parameter_value then null; end;
  delete from public.shared_document_comments where id=reply;
  if not exists(select 1 from public.shared_document_comments where id=reply) then raise exception 'deleted another person''s comment'; end if;
end $$;

-- The viewer reads and nothing else.
set local request.jwt.claim.sub = 'd4000000-0000-4000-8000-000000000004';
do $$ begin
  if (select count(*) from public.shared_documents) <> 1 then raise exception 'viewer cannot read'; end if;
  begin perform public.add_shared_document_comment((select id from made),'No'); raise exception 'viewer commented'; exception when insufficient_privilege then null; end;
  begin perform public.resolve_shared_document_comment((select comment_id from made),true); raise exception 'viewer resolved'; exception when insufficient_privilege then null; end;
end $$;

-- A stranger sees no trace, and guessing the id does not help.
set local request.jwt.claim.sub = 'd5000000-0000-4000-8000-000000000005';
do $$ begin
  if exists(select 1 from public.shared_documents) or exists(select 1 from public.shared_document_members) or exists(select 1 from public.shared_document_versions) or exists(select 1 from public.shared_document_comments) then raise exception 'stranger read a shared document'; end if;
  begin perform public.save_shared_document((select id from made),2,'x','x'); raise exception 'stranger edited'; exception when insufficient_privilege then null; end;
  begin perform public.add_shared_document_comment((select id from made),'x'); raise exception 'stranger commented'; exception when insufficient_privilege then null; end;
  begin perform public.resolve_shared_document_comment((select comment_id from made),true); raise exception 'stranger resolved'; exception when insufficient_privilege then null; end;
end $$;

-- Removing a member closes the document to them at once.
set local request.jwt.claim.sub = 'd1000000-0000-4000-8000-000000000001';
delete from public.shared_document_members where user_id='d2000000-0000-4000-8000-000000000002';
set local request.jwt.claim.sub = 'd2000000-0000-4000-8000-000000000002';
do $$ begin
  if exists(select 1 from public.shared_documents) then raise exception 'removed member still reads'; end if;
  begin perform public.save_shared_document((select id from made),2,'x','x'); raise exception 'removed member edited'; exception when insufficient_privilege then null; end;
end $$;
reset role;
-- Deleting an account removes its comments and keeps the owner's history.
delete from auth.users where id='d2000000-0000-4000-8000-000000000002';
do $$ begin
  if (select count(*) from public.shared_document_versions) <> 2 then raise exception 'history lost with an account'; end if;
  if exists(select 1 from public.shared_document_versions where user_id='d2000000-0000-4000-8000-000000000002') then raise exception 'deleted author still named'; end if;
  if has_function_privilege('anon','public.save_shared_document(uuid,integer,text,text,jsonb)','execute') or has_table_privilege('anon','public.shared_documents','select') then raise exception 'anonymous access'; end if;
end $$;
insert into private.account_deletion_jobs(id,user_id) values (gen_random_uuid(),'d3000000-0000-4000-8000-000000000003');
set local role authenticated;
set local request.jwt.claim.sub = 'd3000000-0000-4000-8000-000000000003';
do $$ begin
  if exists(select 1 from public.shared_documents) then raise exception 'account being deleted still reads'; end if;
  begin perform public.add_shared_document_comment((select id from made),'x'); raise exception 'account being deleted wrote'; exception when insufficient_privilege then null; end;
end $$;
rollback;
