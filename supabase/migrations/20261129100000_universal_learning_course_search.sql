-- Include owner-private EYLO Learn course metadata in Universal Search.
create index if not exists learning_courses_workspace_search_fts_idx
  on public.learning_courses using gin (
    to_tsvector('simple', concat_ws(' ', coalesce(title, ''), coalesce(subject, ''), coalesce(description, '')))
  );

create or replace function public.search_workspace_records(
  p_source text,
  p_query text,
  p_page integer default 1,
  p_page_size integer default 20
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $function$
declare
  table_name text;
  search_document text;
  title_expression text;
  snippet_expression text;
  updated_expression text;
  search_terms tsquery;
  total_count bigint;
  result_items jsonb;
  page_number integer;
  bounded_page_size integer;
begin
  if (select auth.uid()) is null then
    raise exception using errcode = '42501', message = 'Authentication is required.';
  end if;
  if p_source is null or p_source not in ('Project','Idea','SavedPaper','Note','LifeTask','LifeGoal','FlashcardDeck','CalendarEvent','LearningCourse') then
    raise exception using errcode = '22023', message = 'Unsupported workspace search source.';
  end if;
  if p_query is null or char_length(btrim(p_query)) < 2 or char_length(p_query) > 200 then
    raise exception using errcode = '22023', message = 'Search query must be between 2 and 200 characters.';
  end if;
  if p_page is null or p_page < 1 or p_page > 10000 then
    raise exception using errcode = '22023', message = 'Invalid search page.';
  end if;
  if p_page_size is null or p_page_size < 1 or p_page_size > 50 then
    raise exception using errcode = '22023', message = 'Invalid search page size.';
  end if;

  if p_source = 'LearningCourse' then
    table_name := 'learning_courses';
    search_document := 'concat_ws('' '', coalesce(r.title, ''''), coalesce(r.subject, ''''), coalesce(r.description, ''''))';
    title_expression := 'coalesce(nullif(r.title, ''''), ''Untitled course'')';
    snippet_expression := 'coalesce(nullif(r.description, ''''), nullif(r.subject, ''''), r.title, '''')';
    updated_expression := 'r.updated_at';
  else
    table_name := case p_source
      when 'Project' then 'projects'
      when 'Idea' then 'ideas'
      when 'SavedPaper' then 'saved_papers'
      when 'Note' then 'notes'
      when 'LifeTask' then 'life_tasks'
      when 'LifeGoal' then 'life_goals'
      when 'FlashcardDeck' then 'study_flashcard_decks'
      when 'CalendarEvent' then 'calendar_events'
    end;
    search_document := 'coalesce(r.data::text, '''')';
    title_expression := 'coalesce(nullif(r.data ->> ''title'', ''''), nullif(r.data ->> ''name'', ''''), ''Untitled record'')';
    snippet_expression := 'coalesce(r.data ->> ''content'', r.data ->> ''description'', r.data ->> ''abstract'', r.data ->> ''title'', '''')';
    updated_expression := 'r.updated_date';
  end if;

  search_terms := websearch_to_tsquery('simple', btrim(p_query));
  page_number := p_page;
  bounded_page_size := p_page_size;
  execute format(
    'select count(*) from public.%I r where r.user_id = $1 and to_tsvector(''simple'', %s) @@ $2',
    table_name, search_document
  ) into total_count using (select auth.uid()), search_terms;

  execute format(
    'select coalesce(jsonb_agg(jsonb_build_object(
       ''id'', page.id, ''title'', left(page.title, 240), ''snippet'', left(page.snippet, 500),
       ''score'', page.rank, ''updated_date'', page.updated_date
     ) order by page.rank desc, page.updated_date desc, page.id), ''[]''::jsonb)
     from (
       select r.id, %s as title, %s as snippet, %s as updated_date,
         ts_rank(to_tsvector(''simple'', %s), $2) as rank
       from public.%I r
       where r.user_id = $1 and to_tsvector(''simple'', %s) @@ $2
       order by rank desc, r.%I desc, r.id
       limit $3 offset $4
     ) page',
    title_expression, snippet_expression, updated_expression, search_document,
    table_name, search_document, case when p_source = 'LearningCourse' then 'updated_at' else 'updated_date' end
  ) into result_items using (select auth.uid()), search_terms, bounded_page_size, (page_number - 1) * bounded_page_size;

  return jsonb_build_object(
    'items', coalesce(result_items, '[]'::jsonb), 'total', total_count,
    'page', page_number, 'page_size', bounded_page_size
  );
end
$function$;

revoke all on function public.search_workspace_records(text, text, integer, integer) from public, anon;
grant execute on function public.search_workspace_records(text, text, integer, integer) to authenticated;
