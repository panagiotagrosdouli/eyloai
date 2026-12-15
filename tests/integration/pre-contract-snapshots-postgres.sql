-- Synthetic pre-upgrade data in the disposable transaction only.
insert into auth.users(id) values
 ('d0000000-0000-4000-8000-000000000001'),
 ('d0000000-0000-4000-8000-000000000002');
set local request.jwt.claim.sub = 'd0000000-0000-4000-8000-000000000001';
insert into public.eylo_connections(id, user_id, recipient_id, status)
values ('d0000000-0000-4000-8000-000000000003',
 'd0000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-000000000002','accepted');
insert into public.eylo_peer_submissions(user_id, reviewer_id, title, content) values
 ('d0000000-0000-4000-8000-000000000001',null,'EYLO Supervision · v1 · Detached','Preserve detached manuscript'),
 ('d0000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-000000000002','EYLO Supervision · v3 · Active','Preserve active manuscript');
