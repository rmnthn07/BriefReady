-- Atomic single-transaction RPC for POST /api/projects/:id/analyse.
-- Ensures exact 7-parameter signature, server-assigned R1..Rn keys,
-- missing-item evidence guard, service_role grant, and PostgREST schema reload.

drop function if exists public.save_project_analysis(uuid, uuid, text, jsonb, jsonb, jsonb);
drop function if exists public.save_project_analysis(uuid, uuid, text, jsonb, jsonb, jsonb, jsonb);

create or replace function public.save_project_analysis(
  p_project_id uuid,
  p_builder_id uuid,
  p_overview text,
  p_vague_terms jsonb,
  p_decisions jsonb,
  p_requirements jsonb,
  p_warnings jsonb
) returns setof requirements
language plpgsql as $$
declare
  v_proj projects%rowtype;
  v_req record;
  v_next_version int;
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

  for v_req in
    select elem, ord
    from jsonb_array_elements(coalesce(p_requirements, '[]'::jsonb)) with ordinality as t(elem, ord)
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
      'R' || v_req.ord,
      v_req.elem->>'kind',
      v_req.elem->>'description',
      v_req.elem->>'category',
      case
        when v_req.elem->>'category' = 'missing' then null
        else nullif(v_req.elem->>'evidence_quote', '')
      end,
      'original',
      nullif(v_req.elem->>'clarification_note', '')
    );
  end loop;

  select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at, r.req_key), '[]'::jsonb)
  into v_snapshot_reqs
  from requirements r
  where r.project_id = p_project_id;

  select coalesce(max(version), 0) + 1
  into v_next_version
  from brief_snapshots
  where project_id = p_project_id;

  insert into brief_snapshots (project_id, version, label, content)
  values (
    p_project_id,
    v_next_version,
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
      'count', jsonb_array_length(coalesce(p_requirements, '[]'::jsonb)),
      'warnings', coalesce(p_warnings, '[]'::jsonb)
    )
  );

  return query
  select * from requirements
  where project_id = p_project_id
  order by created_at asc, req_key asc;
end;
$$;

grant execute on function public.save_project_analysis(
  uuid, uuid, text, jsonb, jsonb, jsonb, jsonb
) to service_role;

notify pgrst, 'reload schema';
