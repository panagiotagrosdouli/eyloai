-- Forward-only completion for two foreign keys created after the original
-- cascade privilege pass. No grants to application users or schema-wide grants.
do $$
begin
  if exists (
    select 1
    from (values
      ('public.institution_memberships'::regclass, 'user_id', 'auth.users'::regclass, 'c'),
      ('public.eylo_peer_submissions'::regclass, 'authorization_connection_id', 'public.eylo_connections'::regclass, 'n')
    ) as expected(child, field, parent, action)
    where not exists (
      select 1 from pg_catalog.pg_constraint fk
      join pg_catalog.pg_class child on child.oid = fk.conrelid
      join pg_catalog.pg_attribute col on col.attrelid = fk.conrelid and col.attnum = fk.conkey[1]
      join pg_catalog.pg_attribute target on target.attrelid = fk.confrelid and target.attnum = fk.confkey[1]
      where fk.contype = 'f' and fk.convalidated and child.relrowsecurity
        and fk.conrelid = expected.child and fk.confrelid = expected.parent
        and cardinality(fk.conkey) = 1 and col.attname = expected.field
        and target.attname = 'id' and fk.confdeltype::text = expected.action
    )
  ) then
    raise exception 'Unexpected membership or peer cascade schema. Review before granting privileges.';
  end if;
  grant delete, select (user_id) on public.institution_memberships to supabase_auth_admin;
  grant select (authorization_connection_id), update (authorization_connection_id)
    on public.eylo_peer_submissions to supabase_auth_admin;
end $$;
