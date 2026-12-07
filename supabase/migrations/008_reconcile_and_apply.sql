-- Atomic single-transaction RPCs for POST /api/projects/:id/reconcile
-- and POST /api/projects/:id/apply.

create or replace function save_round_reconciliation(
  p_project_id uuid,
  p_builder_id uuid,
  p_round_id uuid,
  p_proposals jsonb
) returns setof change_proposals
language plpgsql as $$
declare
  v_proj projects%rowtype;
  v_round question_rounds%rowtype;
  v_next_version int;
  v_snapshot_reqs jsonb;
  v_prop jsonb;
  v_inserted change_proposals%rowtype;
begin
  select * into v_proj
  from projects
  where id = p_project_id and builder_id = p_builder_id
  for update;

  if not found then
    raise exception 'project_not_found';
  end if;

  select * into v_round
  from question_rounds
  where id = p_round_id and project_id = p_project_id
  for update;

  if not found then
    raise exception 'round_not_found';
  end if;

  if v_round.status <> 'answered' then
    raise exception 'round_not_answered';
  end if;

  if v_round.reconciled_at is not null
     or exists (select 1 from change_proposals where round_id = p_round_id) then
    raise exception 'already_reconciled';
  end if;

  select coalesce(max(version), 0) + 1
  into v_next_version
  from brief_snapshots
  where project_id = p_project_id;

  select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at, r.req_key), '[]'::jsonb)
  into v_snapshot_reqs
  from requirements r
  where r.project_id = p_project_id;

  insert into brief_snapshots (project_id, version, label, content)
  values (
    p_project_id,
    v_next_version,
    'before-round-' || v_round.round_no,
    jsonb_build_object(
      'overview', v_proj.overview,
      'vague_terms', to_jsonb(v_proj.vague_terms),
      'decisions', to_jsonb(v_proj.decisions),
      'requirements', v_snapshot_reqs
    )
  );

  for v_prop in select * from jsonb_array_elements(coalesce(p_proposals, '[]'::jsonb))
  loop
    insert into change_proposals (
      project_id,
      round_id,
      requirement_id,
      change_type,
      previous_text,
      proposed_text,
      supporting_quote,
      reason,
      status,
      resolution
    )
    values (
      p_project_id,
      p_round_id,
      nullif(v_prop->>'requirement_id', '')::uuid,
      v_prop->>'change_type',
      nullif(v_prop->>'previous_text', ''),
      nullif(v_prop->>'proposed_text', ''),
      v_prop->>'supporting_quote',
      v_prop->>'reason',
      'pending',
      coalesce(nullif(v_prop->>'resolution', ''), 'specified')
    )
    returning * into v_inserted;

    return next v_inserted;
  end loop;

  update question_rounds
  set reconciled_at = now()
  where id = p_round_id;

  update projects
  set status = 'reconciling'
  where id = p_project_id;

  insert into project_events (project_id, builder_id, event_type, detail)
  values (
    p_project_id,
    p_builder_id,
    'reconciled',
    jsonb_build_object(
      'round_id', p_round_id,
      'round_no', v_round.round_no,
      'proposal_count', jsonb_array_length(coalesce(p_proposals, '[]'::jsonb))
    )
  );

  return;
end;
$$;

create or replace function apply_round_proposals(
  p_project_id uuid,
  p_builder_id uuid,
  p_round_id uuid
) returns setof requirements
language plpgsql as $$
declare
  v_proj projects%rowtype;
  v_round question_rounds%rowtype;
  v_prop change_proposals%rowtype;
  v_text text;
  v_next_num int;
  v_next_version int;
  v_snapshot_reqs jsonb;
  v_accepted_count int := 0;
  v_rejected_count int := 0;
begin
  select * into v_proj
  from projects
  where id = p_project_id and builder_id = p_builder_id
  for update;

  if not found then
    raise exception 'project_not_found';
  end if;

  select * into v_round
  from question_rounds
  where id = p_round_id and project_id = p_project_id
  for update;

  if not found then
    raise exception 'round_not_found';
  end if;

  if exists (
    select 1 from change_proposals
    where round_id = p_round_id and status = 'pending'
  ) then
    raise exception 'pending_proposals_remain';
  end if;

  if exists (
    select 1 from brief_snapshots
    where project_id = p_project_id
      and label = 'after-round-' || v_round.round_no
  ) then
    raise exception 'already_applied';
  end if;

  select coalesce(
    max(nullif(regexp_replace(req_key, '\D', '', 'g'), '')::int),
    0
  )
  into v_next_num
  from requirements
  where project_id = p_project_id;

  select count(*) filter (where status = 'accepted'),
         count(*) filter (where status = 'rejected')
  into v_accepted_count, v_rejected_count
  from change_proposals
  where round_id = p_round_id;

  for v_prop in
    select *
    from change_proposals
    where round_id = p_round_id
      and status = 'accepted'
    order by created_at, id
  loop
    v_text := coalesce(nullif(btrim(v_prop.final_text), ''), v_prop.proposed_text);

    if v_prop.change_type = 'clarification' and v_prop.resolution = 'specified' then
      update requirements
      set description = coalesce(v_text, description),
          category = 'confirmed',
          evidence_source = 'client_response',
          evidence_quote = v_prop.supporting_quote,
          clarification_note = null,
          origin_proposal_id = v_prop.id
      where id = v_prop.requirement_id
        and project_id = p_project_id;

    elsif v_prop.change_type = 'clarification' and v_prop.resolution = 'not_required' then
      update requirements
      set scope_outcome = 'not_required',
          origin_proposal_id = v_prop.id
      where id = v_prop.requirement_id
        and project_id = p_project_id;

    elsif v_prop.change_type = 'modification' then
      if v_prop.resolution = 'not_required' then
        update requirements
        set scope_outcome = 'not_required',
            origin_proposal_id = v_prop.id
        where id = v_prop.requirement_id
          and project_id = p_project_id;
      else
        update requirements
        set description = coalesce(v_text, description),
            category = 'confirmed',
            evidence_source = 'client_response',
            evidence_quote = v_prop.supporting_quote,
            clarification_note = null,
            origin_proposal_id = v_prop.id
        where id = v_prop.requirement_id
          and project_id = p_project_id;
      end if;

    elsif v_prop.change_type = 'addition' then
      v_next_num := v_next_num + 1;
      insert into requirements (
        project_id,
        req_key,
        kind,
        description,
        category,
        evidence_quote,
        evidence_source,
        is_new_scope,
        scope_outcome,
        origin_proposal_id
      )
      values (
        p_project_id,
        'R' || v_next_num,
        'feature',
        coalesce(v_text, v_prop.supporting_quote),
        'confirmed',
        v_prop.supporting_quote,
        'client_response',
        true,
        'active',
        v_prop.id
      );

    elsif v_prop.change_type = 'rejection' then
      update requirements
      set scope_outcome = 'removed_by_client',
          origin_proposal_id = v_prop.id
      where id = v_prop.requirement_id
        and project_id = p_project_id;
    end if;
  end loop;

  select coalesce(max(version), 0) + 1
  into v_next_version
  from brief_snapshots
  where project_id = p_project_id;

  select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at, r.req_key), '[]'::jsonb)
  into v_snapshot_reqs
  from requirements r
  where r.project_id = p_project_id;

  insert into brief_snapshots (project_id, version, label, content)
  values (
    p_project_id,
    v_next_version,
    'after-round-' || v_round.round_no,
    jsonb_build_object(
      'overview', v_proj.overview,
      'vague_terms', to_jsonb(v_proj.vague_terms),
      'decisions', to_jsonb(v_proj.decisions),
      'requirements', v_snapshot_reqs
    )
  );

  update projects
  set status = 'updated'
  where id = p_project_id;

  insert into project_events (project_id, builder_id, event_type, detail)
  values (
    p_project_id,
    p_builder_id,
    'changes_applied',
    jsonb_build_object(
      'round_id', p_round_id,
      'round_no', v_round.round_no,
      'accepted_count', v_accepted_count,
      'rejected_count', v_rejected_count
    )
  );

  return query
  select *
  from requirements
  where project_id = p_project_id
  order by created_at, req_key;
end;
$$;

grant execute on function save_round_reconciliation(uuid, uuid, uuid, jsonb) to service_role;
grant execute on function apply_round_proposals(uuid, uuid, uuid) to service_role;
