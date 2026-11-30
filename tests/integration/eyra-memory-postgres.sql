create or replace function pg_temp.eyra_memory_assert(ok boolean, message text)
returns void language plpgsql as $$ begin
  if not coalesce(ok, false) then raise exception 'EYRA memory assertion failed: %', message; end if;
end $$;

begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select pg_temp.eyra_memory_assert((public.set_eyra_memory_consent(true)).long_term_memory_enabled,
  'owner can explicitly enable memory');
insert into public.eyra_memories(user_id,category,content) values
  ('00000000-0000-0000-0000-000000000001','preference','Prefers concise explanations of Bayesian methods');
select pg_temp.eyra_memory_assert((select count(*)=1 from public.search_eyra_memory('Bayesian preference',5)),
  'consented owner can retrieve matching active memory');
select pg_temp.eyra_memory_assert((select bool_and(provenance='user_asserted') from public.search_eyra_memory('Bayesian',5)),
  'retrieved records retain user-asserted provenance');
select pg_temp.eyra_memory_assert((select count(*)=0 from public.eyra_memories where user_id='00000000-0000-0000-0000-000000000002'),
  'owner cannot read another account memory');
select pg_temp.eyra_memory_assert(not (public.set_eyra_memory_consent(false)).long_term_memory_enabled,
  'owner can revoke future memory use');
select pg_temp.eyra_memory_assert((select count(*)=0 from public.search_eyra_memory('Bayesian',5)),
  'revoked memory consent immediately disables retrieval');
delete from public.eyra_memories
  where user_id='00000000-0000-0000-0000-000000000001'
    and content='Prefers concise explanations of Bayesian methods';
select pg_temp.eyra_memory_assert((select count(*)=0 from public.eyra_memories),
  'owner can permanently delete memory after revoking consent');
rollback;

begin;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
select pg_temp.eyra_memory_assert((select count(*)=0 from public.eyra_memories),
  'second account cannot read the first account memory');
select pg_temp.eyra_memory_assert((select count(*)=0 from public.search_eyra_memory('Bayesian',5)),
  'second account receives no first-account search matches');
rollback;
