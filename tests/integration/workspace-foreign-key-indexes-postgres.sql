-- Verify actual catalog definitions, not merely index names.
do $$
declare
  target record;
begin
  for target in
    select * from (values
      ('eylo_file_versions_parent_owner_fk_idx', 'eylo_file_versions', array['file_id', 'user_id']::text[]),
      ('eylo_files_project_fk_idx', 'eylo_files', array['project_id']::text[]),
      ('learning_courses_source_note_fk_idx', 'learning_courses', array['source_note_id']::text[]),
      ('learning_progress_assessment_fk_idx', 'learning_lesson_progress', array['assessment_attempt_id']::text[]),
      ('learning_progress_lesson_course_user_fk_idx', 'learning_lesson_progress', array['lesson_id', 'course_id', 'user_id']::text[]),
      ('learning_lessons_course_user_fk_idx', 'learning_lessons', array['course_id', 'user_id']::text[]),
      ('learning_lessons_quiz_fk_idx', 'learning_lessons', array['quiz_id']::text[]),
      ('quiz_attempts_learning_lesson_fk_idx', 'quiz_attempts', array['learning_lesson_id']::text[]),
      ('quiz_attempts_quiz_user_fk_idx', 'quiz_attempts', array['quiz_id', 'user_id']::text[]),
      ('quiz_questions_quiz_user_fk_idx', 'quiz_questions', array['quiz_id', 'user_id']::text[]),
      ('quizzes_source_note_fk_idx', 'quizzes', array['source_note_id']::text[]),
      ('time_entries_life_task_fk_idx', 'time_entries', array['life_task_id']::text[]),
      ('time_entries_project_fk_idx', 'time_entries', array['project_id']::text[])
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
