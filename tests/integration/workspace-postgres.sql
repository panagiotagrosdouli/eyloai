-- Disposable local identities only. These are PostgreSQL role tests, not live accounts.
create function pg_temp.assert(ok boolean, message text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'Assertion failed: %', message; end if; end $$;
insert into auth.users values ('00000000-0000-0000-0000-000000000001'), ('00000000-0000-0000-0000-000000000002');
insert into meetings (id, user_id, data) values
  ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', '{"title":"Private meeting"}');
insert into meeting_participants (meeting_id, owner_user_id, invited_email, user_id, role, status, invited_by) values
  ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'owner@example.test', '00000000-0000-0000-0000-000000000001', 'host', 'accepted', '00000000-0000-0000-0000-000000000001'),
  ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'invitee@example.test', '00000000-0000-0000-0000-000000000002', 'participant', 'accepted', '00000000-0000-0000-0000-000000000001');

set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select pg_temp.assert((select count(*) = 2 from meeting_participants), 'meeting owner reads participant list');
insert into projects (id, user_id, data) values ('10000000-0000-0000-0000-000000000001', auth.uid(), '{"title":"Alpha project", "plan_items":[], "decision_records":[]}');
insert into notes (id, user_id, data) values ('30000000-0000-0000-0000-000000000001', auth.uid(), '{"title":"Alpha note", "content":"Private evidence", "project_id":"10000000-0000-0000-0000-000000000001"}');
update notes set data = data || '{"content":"Revised private evidence"}' where id = '30000000-0000-0000-0000-000000000001';
select pg_temp.assert((select count(*) = 1 from note_versions where version = 1 and snapshot->>'content' = 'Private evidence'), 'database-backed previous note version');
select pg_temp.assert((select version = 2 from notes), 'current note version advances');
insert into life_tasks (user_id, data) values (auth.uid(), '{"title":"Alpha task"}');
insert into life_goals (user_id, data) values (auth.uid(), '{"title":"Alpha goal"}');
insert into study_flashcard_decks (user_id, data) values (auth.uid(), '{"title":"Alpha deck", "cards":[]}');
insert into calendar_events (user_id, data) values (auth.uid(), '{"title":"Alpha event", "start_at":"2026-12-01T10:00:00Z", "end_at":"2026-12-01T11:00:00Z"}');
insert into eylo_files (id, user_id, project_id, name, mime_type, size_bytes) values
  ('20000000-0000-0000-0000-000000000001', auth.uid(), '10000000-0000-0000-0000-000000000001', 'Alpha protocol.md', 'text/markdown', 12);
insert into eylo_file_versions (file_id, user_id, version_number, storage_path, mime_type, size_bytes) values
  ('20000000-0000-0000-0000-000000000001', auth.uid(), 1, '00000000-0000-0000-0000-000000000001/20000000-0000-0000-0000-000000000001/v1.md', 'text/markdown', 12);
insert into storage.objects (bucket_id, name) values ('eylo-files', '00000000-0000-0000-0000-000000000001/20000000-0000-0000-0000-000000000001/v1.md');
select pg_temp.assert((search_private_files('Alpha', 1, 20)->>'total')::int = 1, 'owner file search');
select pg_temp.assert((search_workspace_records('Note', 'Alpha', 1, 20)->>'total')::int = 1, 'owner note search');
select pg_temp.assert((select count(*) >= 6 from activity_events), 'transactional activity history');

-- The same authenticated database role with a different JWT identity sees no A records.
set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
select pg_temp.assert((select count(*) = 1 from meeting_participants where user_id = auth.uid()), 'invited participant reads only own membership');
select pg_temp.assert((select count(*) = 0 from meeting_participants where user_id = '00000000-0000-0000-0000-000000000001'), 'invited participant cannot read another member row');
do $$ declare t text; n bigint; begin
  foreach t in array array['projects','notes','note_versions','life_tasks','life_goals','study_flashcard_decks','calendar_events','activity_events','eylo_files','eylo_file_versions'] loop
    execute format('select count(*) from public.%I', t) into n;
    perform pg_temp.assert(n = 0, 'cross-account select denied: ' || t);
  end loop;
end $$;
select pg_temp.assert((select count(*) = 0 from storage.objects), 'cross-account object metadata hidden');
select pg_temp.assert((search_private_files('Alpha', 1, 20)->>'total')::int = 0, 'cross-account file search');
select pg_temp.assert((search_workspace_records('Note', 'Alpha', 1, 20)->>'total')::int = 0, 'cross-account note search');
-- Exercise write isolation against existing A fixtures as B, including
-- attempted ownership forgery and reassignment of an otherwise writable row.
do $$declare t text; n bigint; b_id uuid; a_id uuid := '00000000-0000-0000-0000-000000000001'; payload jsonb;
begin
  foreach t in array array['projects','notes','life_tasks','life_goals','study_flashcard_decks','calendar_events'] loop
    execute format('update public.%I set data = data where user_id = $1', t) using a_id;
    get diagnostics n = row_count;
    perform pg_temp.assert(n = 0, 'foreign update denied: ' || t);
    execute format('delete from public.%I where user_id = $1', t) using a_id;
    get diagnostics n = row_count;
    perform pg_temp.assert(n = 0, 'foreign delete denied: ' || t);
    payload := case when t = 'calendar_events' then '{"title":"Isolation fixture","start_at":"2026-12-01T10:00:00Z","end_at":"2026-12-01T11:00:00Z"}'::jsonb
      when t = 'study_flashcard_decks' then '{"title":"Isolation fixture","cards":[]}'::jsonb
      else '{"title":"Isolation fixture"}'::jsonb end;
    execute format('insert into public.%I (user_id,data) values (auth.uid(),$1) returning id', t) into b_id using payload;
    begin
      execute format('insert into public.%I (user_id,data) values ($1,$2)', t) using a_id,payload;
      raise exception 'Foreign owner insert succeeded: %', t;
    exception when insufficient_privilege then null; end;
    begin
      execute format('update public.%I set user_id = $1 where id = $2', t) using a_id,b_id;
      raise exception 'Owner reassignment succeeded: %', t;
    exception when insufficient_privilege then null; end;
    execute format('delete from public.%I where id = $1 and user_id = auth.uid()', t) using b_id;
    get diagnostics n = row_count;
    perform pg_temp.assert(n = 1, 'own fixture delete succeeds: ' || t);
  end loop;
end$$;

with changed as (update projects set data = '{"title":"Attacker"}' where id = '10000000-0000-0000-0000-000000000001' returning *)
select pg_temp.assert((select count(*) = 0 from changed), 'cross-account project update denied');
with removed as (delete from eylo_files where id = '20000000-0000-0000-0000-000000000001' returning *)
select pg_temp.assert((select count(*) = 0 from removed), 'cross-account file deletion denied');
do $$ begin
  begin
    insert into eylo_files (user_id, project_id, name, mime_type, size_bytes) values
      (auth.uid(), '10000000-0000-0000-0000-000000000001', 'Unauthorized association', 'text/plain', 1);
    raise exception 'Cross-owner file/project association unexpectedly succeeded';
  exception when insufficient_privilege then null; end;
  begin
    insert into eylo_file_versions (file_id, user_id, version_number, storage_path, mime_type, size_bytes) values
      ('20000000-0000-0000-0000-000000000001', auth.uid(), 2, 'forged', 'text/plain', 1);
    raise exception 'Cross-owner file version unexpectedly succeeded';
  exception when insufficient_privilege or foreign_key_violation then null; end;
  begin
    insert into storage.objects (bucket_id, name) values ('eylo-files', '00000000-0000-0000-0000-000000000001/forged');
    raise exception 'Cross-owner Storage upload unexpectedly succeeded';
  exception when insufficient_privilege then null; end;
end $$;

set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
select pg_temp.assert((select data->>'title' = 'Alpha project' from projects), 'owner project unchanged');
select pg_temp.assert((select count(*) = 1 from eylo_files), 'owner file retained');
-- A successful CAS changes exactly one row; reusing its old version changes zero rows.
do $$ declare old_version timestamptz; n int; begin
  select updated_date into old_version from projects where id = '10000000-0000-0000-0000-000000000001';
  update projects set data = data || '{"plan_items":[{"id":"task-1","title":"Review evidence"}]}'
    where id = '10000000-0000-0000-0000-000000000001' and updated_date = old_version;
  get diagnostics n = row_count;
  perform pg_temp.assert(n = 1, 'first compare-and-set saves');
  update projects set data = data || '{"plan_items":[]}'
    where id = '10000000-0000-0000-0000-000000000001' and updated_date = old_version;
  get diagnostics n = row_count;
  perform pg_temp.assert(n = 0, 'stale compare-and-set denied');
end $$;
reset role;

-- AEGIS: verify note history and project associations in both directions.
-- These extra fixtures are rolled back; the preceding workspace fixtures remain unchanged.
begin;
select pg_temp.assert(
  has_table_privilege('authenticated', 'public.note_versions', 'SELECT')
  and not has_any_column_privilege('authenticated', 'public.note_versions', 'INSERT')
  and not has_any_column_privilege('authenticated', 'public.note_versions', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.note_versions', 'DELETE')
  and not has_table_privilege('authenticated', 'public.note_versions', 'TRUNCATE'),
  'note history is readable but not directly mutable by authenticated clients');
select pg_temp.assert(
  not has_any_column_privilege('anon', 'public.notes', 'SELECT')
  and not has_any_column_privilege('anon', 'public.notes', 'INSERT')
  and not has_any_column_privilege('anon', 'public.notes', 'UPDATE')
  and not has_table_privilege('anon', 'public.notes', 'DELETE')
  and not has_table_privilege('anon', 'public.notes', 'TRUNCATE')
  and not has_any_column_privilege('anon', 'public.note_versions', 'SELECT')
  and not has_any_column_privilege('anon', 'public.note_versions', 'INSERT')
  and not has_any_column_privilege('anon', 'public.note_versions', 'UPDATE')
  and not has_table_privilege('anon', 'public.note_versions', 'DELETE')
  and not has_table_privilege('anon', 'public.note_versions', 'TRUNCATE')
  and not has_function_privilege('anon', 'public.search_notes(text,integer)', 'EXECUTE'),
  'anonymous clients cannot access notes, history or note search');
set local role authenticated;
do $aegis$
declare
  fixture_user_ids uuid[] := array['00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002']::uuid[];
  fixture_project_ids uuid[] := array['71000000-0000-4000-8000-000000000001','71000000-0000-4000-8000-000000000002']::uuid[];
  fixture_note_ids uuid[] := array['72000000-0000-4000-8000-000000000001','72000000-0000-4000-8000-000000000002']::uuid[];
  fixture_search_markers text[] := array['aegisfixturealpha','aegisfixturebeta'];
  i int;
  j int;
  n bigint;
begin
  -- Establish positive controls for both identities before negative tests.
  for i in 1..2 loop
    perform set_config('request.jwt.claim.sub', fixture_user_ids[i]::text, true);
    insert into public.projects(id,user_id,data) values
      (fixture_project_ids[i],auth.uid(),jsonb_build_object('title',fixture_search_markers[i],'plan_items','[]'::jsonb,'decision_records','[]'::jsonb));
    insert into public.notes(id,user_id,data) values
      (fixture_note_ids[i],auth.uid(),jsonb_build_object('title',fixture_search_markers[i],'content','synthetic original','project_id',fixture_project_ids[i]::text));
    update public.notes set data = data || '{"content":"synthetic revision"}' where id = fixture_note_ids[i];
    get diagnostics n = row_count;
    perform pg_temp.assert(n = 1, 'owner can revise linked note');
    perform pg_temp.assert((select count(*) = 1 from public.note_versions v
      where v.note_id = fixture_note_ids[i] and v.user_id = auth.uid() and v.version = 1
        and v.snapshot->>'content' = 'synthetic original'
        and v.snapshot->>'project_id' = fixture_project_ids[i]::text), 'owner sees exact generated history');
    perform pg_temp.assert((select count(*) = 1 from public.search_notes(fixture_search_markers[i], 100) s
      where s.id = fixture_note_ids[i] and s.user_id = auth.uid()), 'owner can search linked note');
  end loop;

  for i in 1..2 loop
    j := 3-i;
    perform set_config('request.jwt.claim.sub', fixture_user_ids[i]::text, true);
    perform pg_temp.assert((select count(*) = 0 from public.notes where id = fixture_note_ids[j]),
      'foreign current note is hidden');
    perform pg_temp.assert((select count(*) = 0 from public.note_versions where note_id = fixture_note_ids[j]),
      'foreign historical note is hidden');
    perform pg_temp.assert((select count(*) = 0 from public.search_notes(fixture_search_markers[j], 100)),
      'foreign note cannot be found by search');

    -- A valid, owned note cannot be linked to the other account's project.
    begin
      update public.notes set data = data || jsonb_build_object('project_id', fixture_project_ids[j]::text)
        where id = fixture_note_ids[i];
      raise exception 'cross-owner project update unexpectedly accepted';
    exception when foreign_key_violation then null; end;
    begin
      insert into public.notes(user_id,data) values
        (auth.uid(), jsonb_build_object('title','synthetic rejected link','project_id',fixture_project_ids[j]::text));
      raise exception 'cross-owner project insert unexpectedly accepted';
    exception when foreign_key_violation then null; end;
    perform pg_temp.assert((select count(*) = 1 from public.notes
      where id = fixture_note_ids[i] and user_id = auth.uid() and version = 2
        and data->>'project_id' = fixture_project_ids[i]::text and data->>'content' = 'synthetic revision'),
      'rejected project links preserve current note');
    perform pg_temp.assert((select count(*) = 1 from public.note_versions v where v.note_id = fixture_note_ids[i]),
      'rejected project links do not create history');

    -- Both owners and foreign callers must be denied direct history mutations.
    for j in 1..2 loop
      begin
        insert into public.note_versions(note_id,user_id,version,snapshot)
          values(fixture_note_ids[j],auth.uid(),99,'{"content":"synthetic rejected history"}');
        raise exception 'direct history insert unexpectedly accepted';
      exception when insufficient_privilege then null; end;
      begin
        update public.note_versions set snapshot = '{"content":"synthetic rejected history"}'
          where note_id = fixture_note_ids[j];
        raise exception 'direct history update unexpectedly accepted';
      exception when insufficient_privilege then null; end;
      begin
        delete from public.note_versions where note_id = fixture_note_ids[j];
        raise exception 'direct history delete unexpectedly accepted';
      exception when insufficient_privilege then null; end;
    end loop;
  end loop;

  -- Owner-side state, project deletion/unlink, and note deletion/cascade.
  for i in 1..2 loop
    perform set_config('request.jwt.claim.sub', fixture_user_ids[i]::text, true);
    perform pg_temp.assert((select count(*) = 1 from public.note_versions v
      where v.note_id = fixture_note_ids[i] and v.user_id = auth.uid() and v.version = 1
        and v.snapshot->>'content' = 'synthetic original'
        and v.snapshot->>'project_id' = fixture_project_ids[i]::text),
      'negative tests preserve original owner history');
    delete from public.projects where id = fixture_project_ids[i];
    get diagnostics n = row_count;
    perform pg_temp.assert(n = 1, 'owner can delete own project');
    perform pg_temp.assert((select count(*) = 1 from public.notes
      where id = fixture_note_ids[i] and user_id = auth.uid() and version = 3
        and data->'project_id' = 'null'::jsonb and data->>'content' = 'synthetic revision'),
      'project deletion unlinks owned note without destroying content');
    perform pg_temp.assert((select count(*) = 2 from public.note_versions where note_id = fixture_note_ids[i]),
      'unlink retains the expected generated history');
    delete from public.notes where id = fixture_note_ids[i];
    get diagnostics n = row_count;
    perform pg_temp.assert(n = 1, 'owner can delete own note');
    perform pg_temp.assert((select count(*) = 0 from public.note_versions where note_id = fixture_note_ids[i]),
      'note deletion cascades to owner-visible history');
  end loop;
end
$aegis$;
reset role;
-- Privileged verification proves actual deletion, not merely RLS invisibility.
select pg_temp.assert((select count(*) = 0 from public.note_versions
  where note_id in ('72000000-0000-4000-8000-000000000001','72000000-0000-4000-8000-000000000002')),
  'both synthetic note histories are physically removed from the local database');
rollback;
