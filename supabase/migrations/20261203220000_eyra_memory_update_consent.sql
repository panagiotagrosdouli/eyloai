-- Forward-only: require active consent for edits as well as inserts.
-- Keep owner read/delete available when consent is revoked.
create trigger eyra_memory_update_consent_guard
  before update on public.eyra_memories
  for each row execute function private.require_eyra_memory_consent();

alter policy eyra_memories_owner_update on public.eyra_memories
  with check ((select auth.uid()) = user_id and exists (
    select 1 from public.eyra_memory_preferences p
    where p.user_id = (select auth.uid()) and p.long_term_memory_enabled
  ));
