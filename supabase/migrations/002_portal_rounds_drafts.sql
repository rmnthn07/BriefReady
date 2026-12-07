-- BriefReady: Portal link, question rounds, and multiple shareable drafts
-- Idempotent migration against the 001 schema.

-- ============================================================================
-- 1. Builder notifications_seen_at
-- ============================================================================

alter table builders
  add column if not exists notifications_seen_at timestamptz;

-- ============================================================================
-- 2. Question rounds
-- ============================================================================

create table if not exists question_rounds (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references projects on delete restrict,
  round_no      int not null,
  status        text not null default 'draft'
                check (status in ('draft','sent','answered')),
  sent_at       timestamptz,
  answered_at   timestamptz,
  reconciled_at timestamptz,
  created_at    timestamptz not null default now(),
  unique (project_id, round_no)
);

-- At most one active (draft or sent) round per project
create unique index if not exists one_active_question_round
  on question_rounds (project_id) where status in ('draft','sent');

create index if not exists question_rounds_project_idx
  on question_rounds (project_id, round_no desc);

alter table question_rounds enable row level security;
grant all privileges on table question_rounds to service_role;

-- ============================================================================
-- 3. Link questions, responses, and change_proposals to question_rounds
-- ============================================================================

-- 3a. questions.round_id (NOT NULL)
alter table questions
  add column if not exists round_id uuid references question_rounds on delete restrict;

-- Backfill any existing questions that have no round_id yet
do $$
declare
  proj record;
  r_id uuid;
begin
  for proj in
    select distinct project_id from questions where round_id is null
  loop
    select id into r_id
    from question_rounds
    where project_id = proj.project_id
    order by round_no asc
    limit 1;

    if r_id is null then
      insert into question_rounds (project_id, round_no, status)
      values (proj.project_id, 1, 'draft')
      returning id into r_id;
    end if;

    update questions
    set round_id = r_id
    where project_id = proj.project_id and round_id is null;
  end loop;
end $$;

alter table questions
  alter column round_id set not null;

create index if not exists questions_round_idx
  on questions (round_id, position);

-- 3b. responses.round_id (replacing link_id)
alter table responses
  add column if not exists round_id uuid references question_rounds on delete restrict;

alter table responses
  drop column if exists link_id;

create index if not exists responses_round_idx
  on responses (round_id);

-- 3c. change_proposals.round_id (replacing link_id)
alter table change_proposals
  add column if not exists round_id uuid references question_rounds on delete restrict;

alter table change_proposals
  drop column if exists link_id;

create index if not exists proposals_round_idx
  on change_proposals (round_id);

-- ============================================================================
-- 4. Simplify share_links to one active 'portal' link per project
-- ============================================================================

alter table share_links
  drop column if exists question_ids,
  drop column if exists round,
  drop column if exists submitted_at;

do $$
declare
  c_name text;
begin
  select conname into c_name
  from pg_constraint
  where conrelid = 'share_links'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) like '%kind%';

  if c_name is not null then
    execute format('alter table share_links drop constraint %I', c_name);
  end if;
end $$;

update share_links set kind = 'portal' where kind <> 'portal';

alter table share_links
  alter column kind set default 'portal';

alter table share_links
  add constraint share_links_kind_check
  check (kind in ('portal'));

create unique index if not exists one_active_portal_link
  on share_links (project_id) where not revoked;

-- Drop final_briefs.client_link_id (portal link is project-scoped)
alter table final_briefs
  drop column if exists client_link_id;

-- ============================================================================
-- 5. final_briefs: 'shared' status, shared_at, and note_to_client
-- ============================================================================

alter table final_briefs
  add column if not exists shared_at timestamptz,
  add column if not exists note_to_client text;

do $$
declare
  c_name text;
begin
  select conname into c_name
  from pg_constraint
  where conrelid = 'final_briefs'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) like '%awaiting_client%';

  if c_name is not null then
    execute format('alter table final_briefs drop constraint %I', c_name);
  end if;
end $$;

alter table final_briefs
  add constraint final_briefs_status_check
  check (status in (
    'draft',
    'shared',
    'awaiting_client',
    'changes_requested',
    'rejected',
    'final',
    'superseded'
  ));

-- ============================================================================
-- 6. version_feedback ('comment') and approval_log ('draft_shared')
-- ============================================================================

do $$
declare
  c_name text;
begin
  select conname into c_name
  from pg_constraint
  where conrelid = 'version_feedback'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) like '%changes_requested%';

  if c_name is not null then
    execute format('alter table version_feedback drop constraint %I', c_name);
  end if;
end $$;

alter table version_feedback
  add constraint version_feedback_kind_check
  check (kind in ('comment','changes_requested','rejected'));

do $$
declare
  c_name text;
begin
  select conname into c_name
  from pg_constraint
  where conrelid = 'approval_log'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) like '%version_created%';

  if c_name is not null then
    execute format('alter table approval_log drop constraint %I', c_name);
  end if;
end $$;

alter table approval_log
  add constraint approval_log_event_check
  check (event in (
    'version_created',
    'draft_shared',
    'builder_approved',
    'changes_requested',
    'rejected',
    'client_approved',
    'finalised',
    'reopened',
    'superseded'
  ));

-- ============================================================================
-- 7. Draft & approval workflow functions
-- ============================================================================

-- Supersede any active version first, then insert the next Draft version.
create or replace function create_next_draft(
  p_project_id uuid,
  p_builder_id uuid,
  p_content jsonb,
  p_markdown text default null,
  p_snapshot_id uuid default null
) returns final_briefs
language plpgsql as $$
declare
  v_prev final_briefs%rowtype;
  v_next_version int;
  v_new final_briefs%rowtype;
begin
  select * into v_prev
  from final_briefs
  where project_id = p_project_id and status <> 'superseded'
  for update;

  if found then
    update final_briefs set status = 'superseded' where id = v_prev.id;
    insert into approval_log (project_id, version_id, builder_id, actor, event)
      values (p_project_id, v_prev.id, p_builder_id, 'builder', 'superseded');
  end if;

  select coalesce(max(version), 0) + 1 into v_next_version
  from final_briefs
  where project_id = p_project_id;

  insert into final_briefs (
    project_id,
    version,
    status,
    content,
    markdown,
    snapshot_id,
    parent_version_id,
    created_by
  )
  values (
    p_project_id,
    v_next_version,
    'draft',
    p_content,
    p_markdown,
    p_snapshot_id,
    v_prev.id,
    p_builder_id
  )
  returning * into v_new;

  insert into approval_log (project_id, version_id, builder_id, actor, event)
    values (p_project_id, v_new.id, p_builder_id, 'builder', 'version_created');

  return v_new;
end $$;

-- Mark a Draft brief as Shared with an optional note to the client.
create or replace function share_draft(
  p_version_id uuid,
  p_builder_id uuid,
  p_note_to_client text default null
) returns final_briefs
language plpgsql as $$
declare
  v final_briefs%rowtype;
begin
  select * into v from final_briefs where id = p_version_id for update;
  if not found then
    raise exception 'final_brief % not found', p_version_id;
  end if;
  if v.status <> 'draft' then
    raise exception 'only draft versions can be shared (current status: %)', v.status;
  end if;

  update final_briefs
  set status = 'shared',
      shared_at = now(),
      note_to_client = coalesce(p_note_to_client, note_to_client)
  where id = v.id
  returning * into v;

  insert into approval_log (project_id, version_id, builder_id, actor, event)
    values (v.project_id, v.id, p_builder_id, 'builder', 'draft_shared');

  return v;
end $$;

-- Record builder approval on a Draft or Shared brief and move it to awaiting_client.
create or replace function builder_approve(
  p_version_id uuid,
  p_builder_id uuid
) returns final_briefs
language plpgsql as $$
declare
  v final_briefs%rowtype;
begin
  select * into v from final_briefs where id = p_version_id for update;
  if not found then
    raise exception 'final_brief % not found', p_version_id;
  end if;
  if v.status not in ('draft', 'shared') then
    raise exception 'cannot approve version in status %', v.status;
  end if;

  insert into version_approvals (version_id, role, builder_id)
  values (v.id, 'builder', p_builder_id)
  on conflict (version_id, role) do nothing;

  update final_briefs
  set status = 'awaiting_client',
      shared_at = coalesce(shared_at, now())
  where id = v.id
  returning * into v;

  insert into approval_log (project_id, version_id, builder_id, actor, event)
    values (v.project_id, v.id, p_builder_id, 'builder', 'builder_approved');

  return v;
end $$;

-- ============================================================================
-- 8. Update builder_dashboard_projects view
-- ============================================================================
-- awaiting_client_answers now reads from question_rounds (status = 'sent').
-- shared_draft_count is appended at the end for CREATE OR REPLACE VIEW compatibility.

create or replace view builder_dashboard_projects as
select
  p.id            as project_id,
  p.builder_id,
  p.name,
  p.status        as project_status,
  p.client_id,
  c.name          as client_name,
  c.company       as client_company,
  p.created_at,
  p.updated_at,
  p.archived_at,
  (select count(*) from requirements r
     where r.project_id = p.id and r.category = 'unclear' and r.scope_outcome = 'active')   as unclear_count,
  (select count(*) from requirements r
     where r.project_id = p.id and r.category = 'missing' and r.scope_outcome = 'active')   as missing_count,
  (select count(*) from change_proposals cp
     where cp.project_id = p.id and cp.status = 'pending')                                  as pending_changes,
  (select count(*) from question_rounds qr
     where qr.project_id = p.id and qr.status = 'sent')                                     as awaiting_client_answers,
  (select fb.version from final_briefs fb
     where fb.project_id = p.id and fb.status <> 'superseded')                              as active_brief_version,
  (select fb.status from final_briefs fb
     where fb.project_id = p.id and fb.status <> 'superseded')                              as active_brief_status,
  (select count(*) from requirements r
     where r.project_id = p.id and r.category = 'confirmed' and r.scope_outcome = 'active') as confirmed_count,
  (select count(*) from final_briefs fb
     where fb.project_id = p.id and fb.status = 'shared')                                   as shared_draft_count
from projects p
left join clients c on c.id = p.client_id;

grant execute on function create_next_draft(uuid, uuid, jsonb, text, uuid) to service_role;
grant execute on function share_draft(uuid, uuid, text) to service_role;
grant execute on function builder_approve(uuid, uuid) to service_role;
