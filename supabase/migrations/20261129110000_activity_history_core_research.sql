-- Capture metadata-only events for the remaining canonical JSONB research
-- collections. User-facing content remains solely in the source records.
-- Apply only after independent disposable PostgreSQL and staging acceptance.
do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'ideas', 'meetings', 'saved_papers', 'saved_researchers',
    'saved_opportunities', 'search_history'
  ] loop
    execute format('drop trigger if exists capture_activity_%I on public.%I', table_name, table_name);
    execute format(
      'create trigger capture_activity_%I after insert or update or delete on public.%I for each row execute function private.capture_activity_event()',
      table_name, table_name
    );
  end loop;
end
$$;
