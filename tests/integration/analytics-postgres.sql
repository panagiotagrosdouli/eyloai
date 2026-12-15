-- Synthetic role checks; rollback all fixtures.
begin;
insert into auth.users(id) values ('a1000000-0000-4000-8000-000000000001'), ('a1000000-0000-4000-8000-000000000002'), ('a1000000-0000-4000-8000-000000000003');
insert into public.profiles(user_id,data) values ('a1000000-0000-4000-8000-000000000001','{"organization":"Fixture lab"}'), ('a1000000-0000-4000-8000-000000000002','{"full_name":"Fixture member"}');
insert into public.projects(user_id,data) values ('a1000000-0000-4000-8000-000000000001','{"title":"Fixture admin project"}'), ('a1000000-0000-4000-8000-000000000002','{"title":"Fixture member project"}'), ('a1000000-0000-4000-8000-000000000003','{"title":"Fixture suspended project"}');
set local role service_role;
insert into public.institution_memberships(user_id,institution_id,institution_name,role,status) values
 ('a1000000-0000-4000-8000-000000000001','fixture-lab','Fixture lab','admin','active'),
 ('a1000000-0000-4000-8000-000000000002','fixture-lab','Fixture lab','member','active'),
 ('a1000000-0000-4000-8000-000000000003','fixture-lab','Fixture lab','member','suspended');
insert into public.watchlists(user_id,data) values ('a1000000-0000-4000-8000-000000000002','{}');
reset role;
set local role authenticated;
set local request.jwt.claim.sub = 'a1000000-0000-4000-8000-000000000002';
do $$ declare a jsonb; begin
 a := public.get_workspace_analytics();
 if a->>'scope' <> 'personal' or a->>'institution_name' <> 'Fixture member' or (a#>>'{counts,projects}')::int <> 1 or (a#>>'{counts,watchlists}')::int <> 1 then raise exception 'Personal analytics mismatch: %',a; end if;
 begin
  update public.institution_memberships set role='owner' where user_id=auth.uid();
  raise exception 'Unauthorized membership update allowed';
 exception when insufficient_privilege then null; end;
 begin
  perform count(*) from public.institution_memberships;
  raise exception 'Unauthorized membership read allowed';
 exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claim.sub = 'a1000000-0000-4000-8000-000000000001';
do $$ declare a jsonb; begin
 a := public.get_workspace_analytics();
 if a->>'scope' <> 'institution' or (a->>'members')::int <> 2 or (a#>>'{counts,projects}')::int <> 2 then raise exception 'Institution analytics mismatch: %',a; end if;
end $$;
set local request.jwt.claim.sub = 'a1000000-0000-4000-8000-000000000003';
do $$ declare a jsonb; begin
 a := public.get_workspace_analytics();
 if a->>'scope' <> 'personal' or a->>'institution_name' <> 'My workspace' or (a#>>'{counts,projects}')::int <> 1 then raise exception 'Suspended membership leaked: %',a; end if;
end $$;
reset role;
set local role anon;
do $$ begin
 begin
  perform public.get_workspace_analytics();
  raise exception 'Anonymous analytics allowed';
 exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
