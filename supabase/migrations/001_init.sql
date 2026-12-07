-- BriefReady: Initial PostgreSQL Schema for Supabase
-- Derived from DATABASE.md (multi-builder accounts, clients, projects,
-- requirements, clarification, reconciliation, snapshots, final briefs,
-- mutual approval, activity feed, triggers, indexes, views, and RLS).

-- ============================================================================
-- 1. Extensions
-- ============================================================================

create extension if not exists citext;

-- ============================================================================
-- 2. Builder accounts & sessions
-- ============================================================================

create table builders (
  id            uuid primary key default gen_random_uuid(),
  email         citext not null unique,
  display_name  text not null,
  password_hash text not null,                 -- argon2id or bcrypt; never store plain text
  is_active     boolean not null default true, -- deactivate instead of delete
  created_at            timestamptz not null default now(),
  last_login_at         timestamptz,
  notifications_seen_at timestamptz
);

create table builder_sessions (
  id          uuid primary key default gen_random_uuid(),
  builder_id  uuid not null references builders on delete restrict,
  token_hash  text not null unique,            -- SHA-256 of the session token
  expires_at  timestamptz not null,
  revoked     boolean not null default false,
  user_agent  text,
  created_at  timestamptz not null default now()
);

-- ============================================================================
-- 3. Clients (managed by a builder)
-- ============================================================================

create table clients (
  id          uuid primary key default gen_random_uuid(),
  builder_id  uuid not null references builders on delete restrict,
  name        text not null,
  email       citext,
  company     text,
  phone       text,
  notes       text,                            -- builder-private, never shown to the client
  is_archived boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint clients_id_builder_uq unique (id, builder_id)
);

-- ============================================================================
-- 4. Projects, requirements, clarification, and client access
-- ============================================================================

create table projects (
  id               uuid primary key default gen_random_uuid(),
  builder_id       uuid not null references builders on delete restrict,
  client_id        uuid,
  name             text not null,
  original_request text not null,              -- read-only after insert (trigger below)
  overview         text,
  vague_terms      jsonb not null default '[]',
  decisions        jsonb not null default '[]',
  status           text not null default 'draft'
                   check (status in ('draft','clarifying','reconciling','updated','finalised')),
  archived_at      timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  -- the client must belong to the same builder as the project
  constraint projects_client_fk foreign key (client_id, builder_id)
    references clients (id, builder_id) on delete restrict
);

create table requirements (
  id                 uuid primary key default gen_random_uuid(),
  project_id         uuid not null references projects on delete restrict,
  req_key            text not null,            -- R1, R2, ...
  kind               text not null
                     check (kind in ('feature','deliverable','constraint','deadline','responsibility','decision')),
  description        text not null,
  category           text not null             -- classification only
                     check (category in ('confirmed','unclear','missing')),
  evidence_quote     text,                     -- null for missing
  evidence_source    text not null default 'original'
                     check (evidence_source in ('original','client_response','builder')),
  clarification_note text,
  is_new_scope       boolean not null default false,
  scope_outcome      text not null default 'active'
                     check (scope_outcome in ('active','not_required','removed_by_client')),
  edited_by_builder  boolean not null default false,
  flagged            boolean not null default false,
  origin_proposal_id uuid,                     -- set when created or changed by an accepted proposal
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (project_id, req_key),
  -- Missing items never carry a quote; every other item has a quote unless the builder created it
  constraint requirements_evidence_rule check (
    (category = 'missing' and evidence_quote is null)
    or (category <> 'missing' and (evidence_source = 'builder' or evidence_quote is not null))
  )
);

create table questions (
  id             uuid primary key default gen_random_uuid(),
  project_id     uuid not null references projects on delete restrict,
  requirement_id uuid not null references requirements on delete restrict,
  text           text not null,
  context        text,                         -- client-facing plain language
  answer_type    text not null default 'text'
                 check (answer_type in ('text','single_choice','multi_choice')),
  options        jsonb not null default '[]',
  is_required    boolean not null default true,
  priority       text not null default 'medium'
                 check (priority in ('high','medium','low')),
  source         text not null default 'manual' check (source in ('ai','manual')),
  builder_intent text,
  position       int not null default 0,
  created_at     timestamptz not null default now()
);

create table share_links (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references projects on delete restrict,
  token_hash   text not null unique,           -- SHA-256 of the random token
  kind         text not null check (kind in ('questions','brief','final')),
  round        int not null default 1,
  question_ids uuid[] not null default '{}',   -- frozen question set for this link
  revoked      boolean not null default false,
  expires_at   timestamptz,
  submitted_at timestamptz,
  created_at   timestamptz not null default now()
);

create table responses (
  id               uuid primary key default gen_random_uuid(),
  link_id          uuid not null references share_links on delete restrict,
  question_id      uuid references questions,  -- null for the free-form note
  answer_text      text,
  selected_options jsonb not null default '[]',
  reference_urls   jsonb not null default '[]',
  created_at       timestamptz not null default now()
);

-- ============================================================================
-- 5. Reconciliation and snapshots
-- ============================================================================

create table change_proposals (
  id               uuid primary key default gen_random_uuid(),
  project_id       uuid not null references projects on delete restrict,
  link_id          uuid references share_links,
  requirement_id   uuid references requirements,   -- null for an addition
  change_type      text not null
                   check (change_type in ('clarification','addition','modification','rejection')),
  previous_text    text,
  proposed_text    text,
  supporting_quote text not null,
  reason           text not null,
  status           text not null default 'pending'  -- review status, separate from classification
                   check (status in ('pending','accepted','rejected')),
  final_text       text,                            -- set when the builder edits before accepting
  resolution       text not null default 'specified'
                   check (resolution in ('specified','not_required')),
  created_at       timestamptz not null default now(),
  reviewed_at      timestamptz,
  constraint proposals_target_rule check (
    (change_type = 'addition' and requirement_id is null)
    or (change_type <> 'addition' and requirement_id is not null)
  )
);

alter table requirements
  add constraint requirements_origin_fk
  foreign key (origin_proposal_id) references change_proposals (id);

create table brief_snapshots (
  id         uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects on delete restrict,
  version    int not null,
  label      text,                              -- initial | before-round-1 | after-round-1
  content    jsonb not null,                    -- full requirements array + overview
  created_at timestamptz not null default now(),
  unique (project_id, version)
);

-- ============================================================================
-- 6. Final brief, mutual approval, and activity feed
-- ============================================================================

create table final_briefs (
  id                uuid primary key default gen_random_uuid(),
  project_id        uuid not null references projects on delete restrict,
  version           int not null,
  status            text not null default 'draft'
                    check (status in ('draft','shared','awaiting_client','changes_requested','rejected','final','superseded')),
  content           jsonb not null,             -- sections[] with items + requirement_ids
  markdown          text,                       -- rendered copy used for export
  snapshot_id       uuid references brief_snapshots,
  client_link_id    uuid references share_links,
  parent_version_id uuid references final_briefs,
  created_by        uuid references builders,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  shared_at         timestamptz,
  finalised_at      timestamptz,
  unique (project_id, version)
);

-- only one active (non-superseded) version per project
create unique index one_active_final_version
  on final_briefs (project_id) where status <> 'superseded';

create table version_approvals (
  id            uuid primary key default gen_random_uuid(),
  version_id    uuid not null references final_briefs on delete restrict,
  role          text not null check (role in ('builder','client')),
  builder_id    uuid references builders,       -- set for builder approvals
  client_id     uuid references clients,        -- the project's client, set for client approvals
  approver_name text,                           -- typed by the client; audit only, not identity proof
  link_id       uuid references share_links,    -- client approvals only
  approved_at   timestamptz not null default now(),
  unique (version_id, role),                    -- one approval per role per version
  constraint approvals_role_rule check (
    (role = 'builder' and builder_id is not null)
    or (role = 'client' and builder_id is null)
  )
);

create table version_feedback (
  id          uuid primary key default gen_random_uuid(),
  version_id  uuid not null references final_briefs on delete restrict,
  kind        text not null check (kind in ('changes_requested','rejected')),
  comment     text,                             -- required for changes_requested (enforced in app and check)
  author_name text,
  link_id     uuid references share_links,
  created_at  timestamptz not null default now(),
  constraint feedback_comment_rule check (kind = 'rejected' or comment is not null)
);

create table approval_log (                     -- append-only history
  id         bigserial primary key,
  project_id uuid not null references projects on delete restrict,
  version_id uuid references final_briefs,
  builder_id uuid references builders,
  actor      text not null check (actor in ('builder','client','system')),
  event      text not null check (event in (
               'version_created','builder_approved','changes_requested','rejected',
               'client_approved','finalised','reopened','superseded')),
  created_at timestamptz not null default now()
);

create table project_events (
  id         bigserial primary key,
  project_id uuid not null references projects on delete restrict,
  builder_id uuid not null references builders,
  event_type text not null,   -- project_created, analysed, link_generated, responses_received,
                              -- reconciled, changes_applied, final_drafted, client_assigned, archived
  detail     jsonb not null default '{}',
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 7. Integrity rules (triggers & mutual finalisation)
-- ============================================================================

-- keep updated_at current
create or replace function touch_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create trigger projects_touch     before update on projects     for each row execute function touch_updated_at();
create trigger clients_touch      before update on clients      for each row execute function touch_updated_at();
create trigger requirements_touch before update on requirements for each row execute function touch_updated_at();
create trigger final_briefs_touch before update on final_briefs for each row execute function touch_updated_at();

-- the original client request is read-only
create or replace function lock_original_request() returns trigger
language plpgsql as $$
begin
  if new.original_request is distinct from old.original_request then
    raise exception 'original_request is read-only';
  end if;
  return new;
end $$;

create trigger projects_lock_original before update on projects
  for each row execute function lock_original_request();

-- a final-brief version that has left Draft cannot change its content
create or replace function lock_final_content() returns trigger
language plpgsql as $$
begin
  if old.status <> 'draft'
     and (new.content is distinct from old.content or new.markdown is distinct from old.markdown) then
    raise exception 'final brief version % is locked', old.id;
  end if;
  return new;
end $$;

create trigger final_briefs_lock before update on final_briefs
  for each row execute function lock_final_content();

-- approval history and activity logs are append-only
create or replace function block_mutation() returns trigger
language plpgsql as $$
begin raise exception '% on % is not allowed (append-only)', tg_op, tg_table_name; end $$;

create trigger approval_log_append_only      before update or delete on approval_log      for each row execute function block_mutation();
create trigger version_approvals_append_only before update or delete on version_approvals for each row execute function block_mutation();
create trigger version_feedback_append_only  before update or delete on version_feedback  for each row execute function block_mutation();
create trigger project_events_append_only    before update or delete on project_events    for each row execute function block_mutation();

-- mutual finalisation (backend logic, not AI)
create or replace function finalise_version(p_version_id uuid) returns boolean
language plpgsql as $$
declare v final_briefs%rowtype;
begin
  select * into v from final_briefs where id = p_version_id for update;
  if not found or v.status <> 'awaiting_client' then
    return false;
  end if;

  if not exists (select 1 from version_approvals where version_id = v.id and role = 'builder')
     or not exists (select 1 from version_approvals where version_id = v.id and role = 'client') then
    return false;
  end if;

  update final_briefs set status = 'final', finalised_at = now() where id = v.id;
  update projects set status = 'finalised' where id = v.project_id;
  insert into approval_log (project_id, version_id, actor, event)
    values (v.project_id, v.id, 'system', 'finalised');
  return true;
end $$;

-- ============================================================================
-- 8. Indexes
-- ============================================================================

create index builder_sessions_builder_idx on builder_sessions (builder_id);

create index clients_builder_idx on clients (builder_id) where not is_archived;
create unique index clients_builder_email_uq on clients (builder_id, email) where email is not null;

create index projects_builder_idx on projects (builder_id, updated_at desc) where archived_at is null;
create index projects_client_idx  on projects (client_id);

create index requirements_project_idx on requirements (project_id, category);
create index questions_project_idx    on questions (project_id, position);
create index questions_req_idx        on questions (requirement_id);
create index share_links_project_idx  on share_links (project_id, kind);
create index responses_link_idx       on responses (link_id);
create index proposals_project_idx    on change_proposals (project_id, status);
create index snapshots_project_idx    on brief_snapshots (project_id, version);
create index final_briefs_project_idx on final_briefs (project_id, version desc);
create index approvals_version_idx    on version_approvals (version_id);
create index feedback_version_idx     on version_feedback (version_id);
create index approval_log_project_idx on approval_log (project_id, created_at desc);
create index project_events_builder_idx on project_events (builder_id, created_at desc);

-- ============================================================================
-- 9. Dashboard views
-- ============================================================================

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
     where r.project_id = p.id and r.category = 'unclear' and r.scope_outcome = 'active') as unclear_count,
  (select count(*) from requirements r
     where r.project_id = p.id and r.category = 'missing' and r.scope_outcome = 'active') as missing_count,
  (select count(*) from change_proposals cp
     where cp.project_id = p.id and cp.status = 'pending')                                  as pending_changes,
  (select count(*) from share_links sl
     where sl.project_id = p.id and sl.kind = 'questions'
       and sl.submitted_at is null and not sl.revoked)                                      as awaiting_client_answers,
  (select fb.version from final_briefs fb
     where fb.project_id = p.id and fb.status <> 'superseded')                              as active_brief_version,
  (select fb.status from final_briefs fb
     where fb.project_id = p.id and fb.status <> 'superseded')                              as active_brief_status,
  (select count(*) from requirements r
     where r.project_id = p.id and r.category = 'confirmed' and r.scope_outcome = 'active') as confirmed_count
from projects p
left join clients c on c.id = p.client_id;

create or replace view builder_dashboard_clients as
select
  c.id            as client_id,
  c.builder_id,
  c.name,
  c.email,
  c.company,
  c.is_archived,
  count(p.id)                                         as project_count,
  count(p.id) filter (where p.status <> 'finalised' and p.archived_at is null) as open_projects,
  max(p.updated_at)                                   as last_activity
from clients c
left join projects p on p.client_id = c.id
group by c.id;

-- ============================================================================
-- 10. Row-level security (second lock)
-- ============================================================================
-- All application access uses the server-side service-role key, which bypasses RLS.
-- Enabling RLS with no policies ensures the public anon key cannot read or write anything.

alter table builders           enable row level security;
alter table builder_sessions   enable row level security;
alter table clients            enable row level security;
alter table projects           enable row level security;
alter table requirements       enable row level security;
alter table questions          enable row level security;
alter table share_links        enable row level security;
alter table responses          enable row level security;
alter table change_proposals   enable row level security;
alter table brief_snapshots    enable row level security;
alter table final_briefs       enable row level security;
alter table version_approvals  enable row level security;
alter table version_feedback   enable row level security;
alter table approval_log       enable row level security;
alter table project_events     enable row level security;

-- Grant full privileges on public schema objects to service_role
grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
