create index if not exists learning_courses_workspace_search_idx
  on public.learning_courses using gin (
    to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(subject, '') || ' ' || coalesce(description, ''))
  );

create index if not exists learning_lessons_workspace_search_idx
  on public.learning_lessons using gin (
    to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(objective, '') || ' ' || coalesce(content, ''))
  );

create or replace function public.search_learning_records(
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
  owner_id uuid := auth.uid();
  search_terms tsquery;
  total_count bigint;
  result_items jsonb;
  page_number integer := p_page;
  bounded_page_size integer := p_page_size;
begin
  if owner_id is null then raise exception using errcode = '42501', message = 'Authentication is required.'; end if;
  if p_source is null or p_source not in ('LearningCourse', 'LearningLesson') then
    raise exception using errcode = '22023', message = 'Unsupported learning search source.';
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

  search_terms := websearch_to_tsquery('simple', btrim(p_query));
  if p_source = 'LearningCourse' then
    select count(*) into total_count from public.learning_courses c
    where c.user_id = owner_id
      and to_tsvector('simple', coalesce(c.title, '') || ' ' || coalesce(c.subject, '') || ' ' || coalesce(c.description, '')) @@ search_terms;
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', page.id, 'title', left(page.title, 240), 'snippet', left(coalesce(nullif(page.description, ''), page.subject, page.title), 500),
      'score', page.rank, 'updated_date', page.updated_at
    ) order by page.rank desc, page.updated_at desc, page.id), '[]'::jsonb) into result_items
    from (
      select c.id, c.title, c.subject, c.description, c.updated_at,
        ts_rank(to_tsvector('simple', coalesce(c.title, '') || ' ' || coalesce(c.subject, '') || ' ' || coalesce(c.description, '')), search_terms) as rank
      from public.learning_courses c where c.user_id = owner_id
        and to_tsvector('simple', coalesce(c.title, '') || ' ' || coalesce(c.subject, '') || ' ' || coalesce(c.description, '')) @@ search_terms
      order by rank desc, c.updated_at desc, c.id limit bounded_page_size offset (page_number - 1) * bounded_page_size
    ) page;
  else
    select count(*) into total_count from public.learning_lessons l
    where l.user_id = owner_id
      and to_tsvector('simple', coalesce(l.title, '') || ' ' || coalesce(l.objective, '') || ' ' || coalesce(l.content, '')) @@ search_terms;
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', page.id, 'course_id', page.course_id, 'title', left(page.title, 240),
      'snippet', left(coalesce(nullif(page.objective, ''), page.content, page.title), 500),
      'score', page.rank, 'updated_date', page.created_at
    ) order by page.rank desc, page.created_at desc, page.id), '[]'::jsonb) into result_items
    from (
      select l.id, l.course_id, l.title, l.objective, l.content, l.created_at,
        ts_rank(to_tsvector('simple', coalesce(l.title, '') || ' ' || coalesce(l.objective, '') || ' ' || coalesce(l.content, '')), search_terms) as rank
      from public.learning_lessons l where l.user_id = owner_id
        and to_tsvector('simple', coalesce(l.title, '') || ' ' || coalesce(l.objective, '') || ' ' || coalesce(l.content, '')) @@ search_terms
      order by rank desc, l.created_at desc, l.id limit bounded_page_size offset (page_number - 1) * bounded_page_size
    ) page;
  end if;

  return jsonb_build_object('items', coalesce(result_items, '[]'::jsonb), 'total', total_count,
    'page', page_number, 'page_size', bounded_page_size);
end
$function$;

revoke all on function public.search_learning_records(text, text, integer, integer) from public, anon;
grant execute on function public.search_learning_records(text, text, integer, integer) to authenticated;
