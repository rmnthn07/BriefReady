-- Atomically create a draft question, creating the open draft round when needed.
create or replace function save_builder_question(
  p_project_id uuid, p_requirement_id uuid, p_text text, p_context text,
  p_answer_type text, p_options jsonb, p_is_required boolean, p_priority text,
  p_source text, p_builder_intent text
) returns jsonb language plpgsql as $$
declare
  v_round question_rounds%rowtype;
  v_question questions%rowtype;
  v_round_no int;
  v_position int;
begin
  perform 1 from projects where id = p_project_id for update;
  if not found then raise exception 'project_not_found'; end if;
  if not exists (select 1 from requirements where id = p_requirement_id and project_id = p_project_id) then
    raise exception 'requirement_not_found';
  end if;
  select * into v_round from question_rounds where project_id = p_project_id and status = 'draft' for update;
  if not found then
    if exists (select 1 from question_rounds where project_id = p_project_id and status = 'sent') then raise exception 'active_round_sent'; end if;
    select coalesce(max(round_no), 0) + 1 into v_round_no from question_rounds where project_id = p_project_id;
    insert into question_rounds(project_id, round_no, status) values (p_project_id, v_round_no, 'draft') returning * into v_round;
  end if;
  select coalesce(max(position), -1) + 1 into v_position from questions where round_id = v_round.id;
  insert into questions(project_id, requirement_id, round_id, text, context, answer_type, options, is_required, priority, source, builder_intent, position)
  values (p_project_id, p_requirement_id, v_round.id, p_text, nullif(p_context, ''), p_answer_type, coalesce(p_options, '[]'::jsonb), p_is_required, p_priority, p_source, p_builder_intent, v_position)
  returning * into v_question;
  update requirements set flagged = true, updated_at = now() where id = p_requirement_id;
  return jsonb_build_object('round', to_jsonb(v_round), 'question', to_jsonb(v_question));
end $$;
grant execute on function save_builder_question(uuid,uuid,text,text,text,jsonb,boolean,text,text,text) to service_role;
