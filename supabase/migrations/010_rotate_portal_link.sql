-- Atomic single-transaction RPC for POST /api/projects/:id/portal-link.
-- Serializes concurrent calls per project via FOR UPDATE on projects,
-- revokes any active portal link when p_rotate is true, inserts the new link,
-- and logs a project_events row in one transaction.

create or replace function public.rotate_portal_link(
  p_project_id uuid,
  p_builder_id uuid,
  p_token_hash text,
  p_rotate boolean default false
) returns table (
  created boolean,
  created_at timestamptz
)
language plpgsql as $$
declare
  v_proj projects%rowtype;
  v_existing share_links%rowtype;
  v_created_at timestamptz;
begin
  select * into v_proj
  from projects
  where id = p_project_id and builder_id = p_builder_id
  for update;

  if not found then
    raise exception 'project_not_found';
  end if;

  select * into v_existing
  from share_links
  where project_id = p_project_id
    and kind = 'portal'
    and revoked = false
  limit 1;

  if v_existing.id is not null and not coalesce(p_rotate, false) then
    return query select false, v_existing.created_at;
    return;
  end if;

  if v_existing.id is not null then
    update share_links
    set revoked = true
    where id = v_existing.id;
  end if;

  insert into share_links (
    project_id,
    token_hash,
    kind,
    revoked
  )
  values (
    p_project_id,
    p_token_hash,
    'portal',
    false
  )
  returning share_links.created_at into v_created_at;

  insert into project_events (project_id, builder_id, event_type, detail)
  values (
    p_project_id,
    p_builder_id,
    'portal_link_created',
    jsonb_build_object('rotated', v_existing.id is not null)
  );

  return query select true, v_created_at;
end;
$$;

grant execute on function public.rotate_portal_link(
  uuid, uuid, text, boolean
) to service_role;

notify pgrst, 'reload schema';
