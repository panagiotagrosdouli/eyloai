-- Run immediately after the canonical migration sequence, before fixture-specific grants.
do $$
begin
  if not has_table_privilege('supabase_auth_admin','public.institution_memberships','DELETE')
     or not has_column_privilege('supabase_auth_admin','public.institution_memberships','user_id','SELECT')
     or not has_column_privilege('supabase_auth_admin','public.eylo_peer_submissions','authorization_connection_id','UPDATE')
     or not has_column_privilege('supabase_auth_admin','public.eylo_peer_submissions','authorization_connection_id','SELECT') then
    raise exception 'Required late cascade privileges missing';
  end if;
  if has_column_privilege('supabase_auth_admin','public.institution_memberships','role','SELECT, UPDATE')
     or has_column_privilege('supabase_auth_admin','public.eylo_peer_submissions','content','SELECT, UPDATE')
     or has_table_privilege('authenticated','public.institution_memberships','DELETE')
     or has_table_privilege('anon','public.institution_memberships','DELETE') then
    raise exception 'Unexpected role, content or membership access';
  end if;
end $$;
