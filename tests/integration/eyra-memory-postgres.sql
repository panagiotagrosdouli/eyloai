-- Consent-gated EYRA memory integration test. Disposable PostgreSQL only.
create function pg_temp.eyra_memory_assert(ok boolean, reason text) returns void
language plpgsql as $$
begin
  if ok is distinct from true then raise exception 'EYRA memory: %', reason; end if;
end $$;

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select pg_temp.eyra_memory_assert(
  (select count(*) = 0 from public.search_eyra_memory('Greek study preferences', 5)),
  'memory search is empty before explicit consent');
do $$ declare refused boolean := false; begin
  begin
    insert into public.eyra_memories(user_id, category, content)
    values(auth.uid(), 'preference', 'I prefer Greek study plans.');
  exception when insufficient_privilege then refused := true; end;
  perform pg_temp.eyra_memory_assert(refused, 'insert is rejected before explicit consent');
end $$;

select pg_temp.eyra_memory_assert(
  (select long_term_memory_enabled from public.set_eyra_memory_consent(true)),
  'consent RPC records an explicit opt-in');
insert into public.eyra_memories(user_id, category, content)
values(auth.uid(), 'preference', 'I prefer Greek study plans.');
select pg_temp.eyra_memory_assert(
  (select count(*) = 1 from public.search_eyra_memory('Greek study preferences', 5)
    where provenance = 'user_asserted' and content = 'I prefer Greek study plans.'),
  'consented user assertion is searchable with provenance');
select pg_temp.eyra_memory_assert(
  (select count(*) = 1 from public.search_eyra_memory('μελέτη OR Greek study preferences', 5)
    where content = 'I prefer Greek study plans.'),
  'multilingual alternatives retrieve original English memory');
insert into public.eyra_memories(user_id, category, content)
values(auth.uid(), 'interest', 'Μου αρέσει η ρομποτική.');
select pg_temp.eyra_memory_assert(
  (select count(*) = 1 from public.search_eyra_memory('robotics OR ρομποτική OR Robotik', 5)
    where content = 'Μου αρέσει η ρομποτική.'),
  'multilingual alternatives retrieve original Greek memory');

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
select pg_temp.eyra_memory_assert((select count(*) = 0 from public.eyra_memories),
  'another account cannot read saved memory');
select pg_temp.eyra_memory_assert(
  (select count(*) = 0 from public.search_eyra_memory('Greek study preferences', 5)),
  'another account cannot retrieve saved memory');
select pg_temp.eyra_memory_assert(
  (select count(*) = 0 from public.search_eyra_memory('robotics OR ρομποτική OR Robotik', 5)),
  'another account cannot retrieve multilingual memory');

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
update public.eyra_memories set content = 'I prefer Greek study plans and notes.' where category = 'preference' and user_id = auth.uid();
select pg_temp.eyra_memory_assert(found_count = 1, 'consented owner can edit memory') from (select count(*) as found_count from public.eyra_memories where content = 'I prefer Greek study plans and notes.') verified;
select public.set_eyra_memory_consent(false);
select pg_temp.eyra_memory_assert(
  (select count(*) = 0 from public.search_eyra_memory('Greek study preferences', 5)),
  'revoked consent immediately disables retrieval');
select pg_temp.eyra_memory_assert(
  (select count(*) = 0 from public.search_eyra_memory('robotics OR ρομποτική OR Robotik', 5)),
  'revoked consent disables multilingual retrieval');
select pg_temp.eyra_memory_assert((select count(*) = 2 from public.eyra_memories),
  'revocation retains the entry for user review and deletion');
do $$ declare refused boolean := false; begin
  begin
    update public.eyra_memories set content = 'Unauthorized edit after revocation' where user_id = auth.uid();
  exception when insufficient_privilege then refused := true; end;
  perform pg_temp.eyra_memory_assert(refused, 'revoked consent rejects memory updates');
end $$;
select pg_temp.eyra_memory_assert((select count(*) = 0 from public.eyra_memories where content = 'Unauthorized edit after revocation'),
  'revoked memory content remains unchanged');
delete from public.eyra_memories where user_id = auth.uid();
select pg_temp.eyra_memory_assert((select count(*) = 0 from public.eyra_memories),
  'owner can permanently delete a memory entry');
reset role;
