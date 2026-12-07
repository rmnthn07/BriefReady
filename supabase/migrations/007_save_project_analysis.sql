-- Atomic single-transaction RPC for POST /api/projects/:id/analyse.
-- Inserts requirements (R1..Rn), updates project overview/vague_terms/decisions,
-- saves the "initial" brief_snapshot, and logs the 'analysed' project_event.

create or replace function save_project_analysis(
  p_project_id uuid,
  p_builder_id uuid,
  p_overview text,
  p_vague_terms jsonb,
  p_decisions jsonb,
  p_requirements jsonb,
  p_warnings jsonb default '[]'
) returns setof requirements
language plpgsql as $$
declare
  v_proj projects%rowtype;
  v_req jsonb;
  v_snapshot_reqs jsonb;
begin
  select * into v_proj
  from projects
  where id = p_project_id and builder_id = p_builder_id
  for update;

  if not found then
    raise exception 'project_not_found';
  end if;

  if exists (select 1 from requirements where project_id = p_project_id) then
    raise exception 'already_analysed';
  end if;

  update projects
  set overview = p_overview,
      vague_terms = coalesce(p_vague_terms, '[]'::jsonb),
      decisions = coalesce(p_decisions, '[]'::jsonb)
  where id = p_project_id;

  for v_req in select * from jsonb_array_elements(p_requirements)
  loop
    insert into requirements (
      project_id,
      req_key,
      kind,
      description,
      category,
      evidence_quote,
      evidence_source,
      clarification_note
    )
    values (
      p_project_id,
      v_req->>'req_key',
      v_req->>'kind',
      v_req->>'description',
      v_req->>'category',
      nullif(v_req->>'evidence_quote', ''),
      'original',
      nullif(v_req->>'clarification_note', '')
    );
  end loop;

  select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at, r.req_key), '[]'::jsonb)
  into v_snapshot_reqs
  from requirements r
  where r.project_id = p_project_id;

  insert into brief_snapshots (project_id, version, label, content)
  values (
    p_project_id,
    1,
    'initial',
    jsonb_build_object(
      'overview', p_overview,
      'vague_terms', coalesce(p_vague_terms, '[]'::jsonb),
      'decisions', coalesce(p_decisions, '[]'::jsonb),
      'requirements', v_snapshot_reqs
    )
  );

  insert into project_events (project_id, builder_id, event_type, detail)
  values (
    p_project_id,
    p_builder_id,
    'analysed',
    jsonb_build_object(
      'count', jsonb_array_length(p_requirements),
      'warnings', coalesce(p_warnings, '[]'::jsonb)
    )
  );

  return query
  select * from requirements
  where project_id = p_project_id
  order by created_at asc;
end $$;

grant execute on function save_project_analysis(
  uuid, uuid, text, jsonb, jsonb, jsonb, jsonb
) to service_role;
