-- Create the project and link its selected evidence in a single transaction.
create or replace function public.create_research_project_with_papers(
  p_title text,
  p_goal text,
  p_eyra_analysis text,
  p_papers jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  project public.projects%rowtype;
  saved public.saved_papers%rowtype;
  paper jsonb;
  paper_snapshot jsonb;
  saved_rows jsonb := '[]'::jsonb;
  paper_uuid uuid;
begin
  if caller is null then
    raise exception 'Authentication is required' using errcode = '42501';
  end if;
  if p_title is null or char_length(btrim(p_title)) not between 1 and 160
      or p_goal is null or char_length(btrim(p_goal)) not between 1 and 5000
      or p_eyra_analysis is null or char_length(p_eyra_analysis) > 20000
      or jsonb_typeof(p_papers) is distinct from 'array'
      or jsonb_array_length(p_papers) not between 1 and 50 then
    raise exception 'Research project input is invalid' using errcode = '23514';
  end if;

  if (select count(distinct value ->> 'paper_id') from jsonb_array_elements(p_papers)) <> jsonb_array_length(p_papers) then
    raise exception 'Selected paper list contains duplicates' using errcode = '23514';
  end if;

  insert into public.projects(user_id, data)
  values (caller, jsonb_build_object(
    'title', btrim(p_title),
    'goal', btrim(p_goal),
    'status', 'active',
    'eyra_analysis', p_eyra_analysis,
    'evidence_papers', '[]'::jsonb
  ))
  returning * into project;

  for paper in select value from jsonb_array_elements(p_papers)
  loop
    if jsonb_typeof(paper) is distinct from 'object'
        or coalesce(paper ->> 'paper_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'Selected paper input is invalid' using errcode = '23514';
    end if;
    paper_uuid := (paper ->> 'paper_id')::uuid;
    select * into saved from public.saved_papers
    where id = paper_uuid and user_id = caller
    for share;
    if not found then
      raise exception 'Selected paper was not found in this account' using errcode = 'P0002';
    end if;

    paper_snapshot := saved.data || jsonb_strip_nulls(jsonb_build_object(
      'id', saved.id,
      'project_id', project.id,
      'project_title', project.data ->> 'title'
    ));
    saved_rows := saved_rows || jsonb_build_array(jsonb_build_object('id', saved.id, 'user_id', caller, 'data', paper_snapshot));
  end loop;

  update public.projects set data = jsonb_set(data, '{evidence_papers}', saved_rows)
  where id = project.id and user_id = caller
  returning * into project;

  return jsonb_build_object('project', to_jsonb(project), 'papers', saved_rows);
end;
$$;

revoke all on function public.create_research_project_with_papers(text, text, text, jsonb) from public, anon;
grant execute on function public.create_research_project_with_papers(text, text, text, jsonb) to authenticated;
