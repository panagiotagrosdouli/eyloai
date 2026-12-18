-- Verify actual catalog definitions, not merely index names.
do $$
declare
  target record;
begin
  for target in
    select * from (values
      ('eyra_agent_actions_run_user_fk_idx', 'eyra_agent_actions', array['run_id', 'user_id']::text[]),
      ('eyra_messages_conversation_user_fk_idx', 'eyra_messages', array['conversation_id', 'user_id']::text[]),
      ('grant_applications_saved_opportunity_user_fk_idx', 'grant_applications', array['saved_opportunity_id', 'user_id']::text[]),
      ('grant_applications_project_user_fk_idx', 'grant_applications', array['project_id', 'user_id']::text[]),
      ('meeting_participants_invited_by_fk_idx', 'meeting_participants', array['invited_by']::text[])
    ) as expected(index_name, table_name, columns)
  loop
    if not exists (
      select 1
      from pg_index i
      join pg_class idx on idx.oid = i.indexrelid
      join pg_am am on am.oid = idx.relam
      where i.indrelid = to_regclass('public.' || target.table_name)
        and idx.relnamespace = 'public'::regnamespace
        and idx.relname = target.index_name
        and am.amname = 'btree'
        and i.indisvalid and i.indisready and i.indislive
        and i.indpred is null and i.indexprs is null
        and i.indnkeyatts = cardinality(target.columns)
        and i.indnatts = cardinality(target.columns)
        and array(
          select a.attname::text
          from unnest(i.indkey) with ordinality as k(attnum, position)
          join pg_attribute a on a.attrelid = i.indrelid and a.attnum = k.attnum
          order by k.position
        ) = target.columns
    ) then
      raise exception 'Missing or invalid covering index: % on % (%)',
        target.index_name, target.table_name, target.columns;
    end if;
  end loop;
end $$;
