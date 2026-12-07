# BriefReady: Database Schema

PostgreSQL schema for BriefReady (Supabase). It covers the whole product: builder accounts and dashboards, clients, projects, requirement analysis, clarification questions, client responses, AI change proposals, snapshots, the final brief, mutual approval and history.

This file replaces the schema in `MVP.md` section 8. Run it as `supabase/migrations/001_init.sql`.

---

## 1. What this schema supports

| Need | Tables |
|---|---|
| Several builders, each with their own login and dashboard | `builders`, `builder_sessions` |
| Clients managed by a builder and linked to projects | `clients`, `projects.client_id` |
| Project, original request, requirements with evidence | `projects`, `requirements` |
| Builder-directed clarification | `questions` |
| No-login client access through tokens | `share_links`, `responses` |
| AI reconciliation and builder review | `change_proposals`, `brief_snapshots` |
| Final professional brief and versions | `final_briefs` |
| Mutual approval, feedback and history | `version_approvals`, `version_feedback`, `approval_log` |
| Dashboard activity feed | `project_events` |

**Design rules**

1. Every row belongs to exactly one builder, directly (`builders`, `clients`, `projects`) or through its project.
2. The original request is read-only. The database rejects changes to it.
3. Approval history is append-only. Rows cannot be updated or deleted.
4. A final-brief version that has left Draft cannot have its content changed.
5. Only one active (non-superseded) final-brief version exists per project.
6. Nothing is hard-deleted. Builders are deactivated, clients and projects are archived.
7. Classification (`requirements.category`) and review status (`change_proposals.status`) are separate columns.
8. The browser never talks to the database. All access goes through server routes with the service-role key. Row-level security is enabled with no policies as a second lock.

---

## 2. Entity map

```mermaid
erDiagram
  builders ||--o{ builder_sessions : has
  builders ||--o{ clients : owns
  builders ||--o{ projects : owns
  clients ||--o{ projects : "is client of"
  projects ||--o{ requirements : has
  projects ||--o{ questions : has
  projects ||--o{ share_links : has
  projects ||--o{ change_proposals : has
  projects ||--o{ brief_snapshots : has
  projects ||--o{ final_briefs : has
  projects ||--o{ project_events : logs
  requirements ||--o{ questions : "clarified by"
  questions ||--o{ responses : answered_by
  share_links ||--o{ responses : collects
  requirements ||--o{ change_proposals : "changed by"
  final_briefs ||--o{ version_approvals : "approved by"
  final_briefs ||--o{ version_feedback : receives
  final_briefs ||--o{ approval_log : records
  share_links ||--o| final_briefs : "client link for"
```

---

## 3. Schema

### 3.1 Extensions

```sql
create extension if not exists citext;
```

### 3.2 Builder accounts

```sql
create table builders (
  id            uuid primary key default gen_random_uuid(),
  email         citext not null unique,
  display_name  text not null,
  password_hash text not null,                 -- argon2id or bcrypt; never store plain text
  is_active     boolean not null default true, -- deactivate instead of delete
  created_at    timestamptz not null default now(),
  last_login_at timestamptz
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
```

### 3.3 Clients (managed by a builder)

```sql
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
```

A client who works with two builders is stored as two rows, one per builder, so each builder's data stays separate.

### 3.4 Projects and requirements

```sql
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
  unique (project_id, req_key),
  -- Missing items never carry a quote; every other item has a quote unless the builder created it
  constraint requirements_evidence_rule check (
    (category = 'missing' and evidence_quote is null)
    or (category <> 'missing' and (evidence_source = 'builder' or evidence_quote is not null))
  )
);
```

### 3.5 Clarification and client access

```sql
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
```

### 3.6 Reconciliation and snapshots

```sql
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
```

### 3.7 Final brief and mutual approval

```sql
create table final_briefs (
  id                uuid primary key default gen_random_uuid(),
  project_id        uuid not null references projects on delete restrict,
  version           int not null,
  status            text not null default 'draft'
                    check (status in ('draft','awaiting_client','changes_requested','rejected','final','superseded')),
  content           jsonb not null,             -- sections[] with items + requirement_ids
  markdown          text,                       -- rendered copy used for export
  snapshot_id       uuid references brief_snapshots,
  client_link_id    uuid references share_links,
  parent_version_id uuid references final_briefs,
  created_by        uuid references builders,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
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
```

### 3.8 Dashboard activity feed

```sql
create table project_events (
  id         bigserial primary key,
  project_id uuid not null references projects on delete restrict,
  builder_id uuid not null references builders,
  event_type text not null,   -- project_created, analysed, link_generated, responses_received,
                              -- reconciled, changes_applied, final_drafted, client_assigned, archived
  detail     jsonb not null default '{}',
  created_at timestamptz not null default now()
);
```

---

## 4. Integrity rules in the database

These make the product rules hold even if application code has a bug.

```sql
-- keep updated_at current
create or replace function touch_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create trigger projects_touch     before update on projects     for each row execute function touch_updated_at();
create trigger clients_touch      before update on clients      for each row execute function touch_updated_at();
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

-- approval history is append-only
create or replace function block_mutation() returns trigger
language plpgsql as $$
begin raise exception '% on % is not allowed (append-only)', tg_op, tg_table_name; end $$;

create trigger approval_log_append_only      before update or delete on approval_log      for each row execute function block_mutation();
create trigger version_approvals_append_only before update or delete on version_approvals for each row execute function block_mutation();
create trigger version_feedback_append_only  before update or delete on version_feedback  for each row execute function block_mutation();
create trigger project_events_append_only    before update or delete on project_events    for each row execute function block_mutation();
```

### Mutual finalisation (backend logic, not AI)

Called from the server after a client approval is stored. It runs in one transaction and changes nothing unless both approvals exist for the same active version.

```sql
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
```

---

## 5. Indexes

```sql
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
```

---

## 6. Dashboard views

Each builder sees only their own data. Every query against these views **must** filter by the logged-in builder: `where builder_id = $1`.

```sql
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
     where fb.project_id = p.id and fb.status <> 'superseded')                              as active_brief_status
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
```

**Example queries**

```sql
-- projects tab
select * from builder_dashboard_projects
where builder_id = $1 and archived_at is null
order by updated_at desc;

-- items needing the builder's attention
select * from builder_dashboard_projects
where builder_id = $1 and archived_at is null
  and (pending_changes > 0 or active_brief_status in ('changes_requested','rejected'));

-- clients tab
select * from builder_dashboard_clients
where builder_id = $1 and not is_archived
order by last_activity desc nulls last;

-- activity feed
select e.*, p.name as project_name
from project_events e join projects p on p.id = e.project_id
where e.builder_id = $1
order by e.created_at desc limit 20;
```

---

## 7. Row-level security (second lock)

The server uses the service-role key, which bypasses RLS. Enabling RLS with no policies means the public anon key can read nothing.

```sql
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
```

---

## 8. Access model

| Actor | How they reach data | Limit |
|---|---|---|
| Builder | Email + password, session cookie, server routes | Only rows where `projects.builder_id` (or `clients.builder_id`) equals their ID |
| Client | Random token in a link, no account | Only the one project and one link or version bound to that token; allow-listed fields |
| Public / anon key | Not used | RLS denies everything |

Ownership check for any project-scoped route: load the project with `where id = $1 and builder_id = $session`, and return 404 if missing. Never trust a project ID from the browser alone.

---

## 9. Screen and feature mapping

| Screen or feature | Reads and writes |
|---|---|
| Login, logout | `builders`, `builder_sessions` |
| Dashboard: Projects tab | `builder_dashboard_projects` |
| Dashboard: Clients tab, add/edit/archive client | `clients`, `builder_dashboard_clients` |
| Dashboard: activity feed | `project_events` |
| Create Project (pick or add a client) | `projects`, `clients`, `requirements`, `brief_snapshots` |
| Builder Workspace: Brief tab | `projects`, `requirements` |
| Questions tab, link modal | `questions`, `share_links` |
| Client Portal: questions | `share_links`, `questions`, `responses` |
| Responses tab, Change Review | `responses`, `change_proposals`, `brief_snapshots`, `requirements` |
| Updated Brief tab | `brief_snapshots`, `requirements` |
| Final Brief tab, Client Portal: final brief | `final_briefs`, `version_approvals`, `version_feedback`, `approval_log`, `share_links` |

---

## 10. API changes from the multi-builder update

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/auth/register` | Create a builder account (protected by an invite code in `REGISTRATION_CODE`) |
| POST | `/api/auth/login` | Check email and password, create session |
| POST | `/api/auth/logout` | Revoke session |
| GET | `/api/dashboard` | Projects, clients, attention items for the logged-in builder |
| GET / POST | `/api/clients` | List and create clients |
| PATCH | `/api/clients/:id` | Edit or archive a client |
| PATCH | `/api/projects/:id` | Assign or change client, archive project |

All existing builder routes now resolve the builder from the session and filter by `builder_id`. The shared `BUILDER_PASSWORD` is removed. New environment variable: `REGISTRATION_CODE`.

---

## 11. Seed data (development only)

```sql
-- replace the hash with a real argon2id or bcrypt hash generated by your app
insert into builders (id, email, display_name, password_hash)
values ('00000000-0000-0000-0000-000000000001', 'builder@example.com', 'Demo Builder', '<hash>');

insert into clients (id, builder_id, name, email, company)
values ('00000000-0000-0000-0000-0000000000c1',
        '00000000-0000-0000-0000-000000000001',
        'Asha Mehta', 'asha@example.com', 'Threadline Clothing');

insert into projects (builder_id, client_id, name, original_request)
values ('00000000-0000-0000-0000-000000000001',
        '00000000-0000-0000-0000-0000000000c1',
        'Threadline e-commerce site',
        'I need an e-commerce website for my clothing brand. It should have a modern UI, user login, product browsing and payment integration. It should be completed as soon as possible.');
```

---

## 12. Impact on the MVP plan

- **Replaces** the shared-password gate (FR-31). Auth becomes per-builder accounts with hashed passwords.
- **Adds** a Dashboard as the home screen (projects tab, clients tab, activity), registration, and client management.
- **Screens:** the four primary screens become five: Dashboard, Builder Workspace, Change Review, Client Portal, plus the login page.
- **Time:** about 1.5 h more in Phase 1 (accounts, hashing, sessions) and Phase 2 (dashboard and client management). Cut the activity feed and client archive first if you run short.
- **Still true:** the client side is unchanged. Clients never log in and always use a token link.

## 13. Migration order

1. Extensions, then builders and sessions, then clients.
2. Projects, requirements, questions, links, responses.
3. Change proposals, then the `origin_proposal_id` foreign key, then snapshots.
4. Final briefs, approvals, feedback, logs, project events.
5. Triggers and `finalise_version`.
6. Indexes, views, then RLS.

Run each section in order in the Supabase SQL editor, or paste them into one migration file in this order.

---

## 14. Portal link, question rounds, and shareable drafts (`002_portal_rounds_drafts.sql`)

Additive update to `001_init.sql` (applied via `supabase/migrations/002_portal_rounds_drafts.sql`):

- **`builders.notifications_seen_at`:** Tracks when the builder last viewed notifications in the dashboard header.
- **`question_rounds`:** First-class clarification rounds (`id`, `project_id`, `round_no`, `status` in `draft | sent | answered`, `sent_at`, `answered_at`, `reconciled_at`, `created_at`), with partial unique index `one_active_question_round` allowing at most one `draft` or `sent` round per project.
- **Round foreign keys:** `questions.round_id` (`NOT NULL`), `responses.round_id`, and `change_proposals.round_id` replace `link_id` on `responses` and `change_proposals`.
- **Single portal link (`share_links`):** Simplified to `kind = 'portal'` with partial unique index `one_active_portal_link` (`where not revoked`). Dropped `question_ids`, `round`, `submitted_at`, and `final_briefs.client_link_id`.
- **Shareable drafts (`final_briefs`):** Added `'shared'` to `status`, plus `shared_at` and `note_to_client`.
- **Feedback & audit log:** `version_feedback.kind` adds `'comment'`; `approval_log.event` adds `'draft_shared'`.
- **Database functions:**
  - `create_next_draft(p_project_id, p_builder_id, p_content, p_markdown, p_snapshot_id)` — supersedes the previous non-superseded version first, then inserts the next `draft`.
  - `share_draft(p_version_id, p_builder_id, p_note_to_client)` — moves a `draft` to `'shared'`, sets `shared_at`, and logs `'draft_shared'`.
  - `builder_approve(p_version_id, p_builder_id)` — records builder approval in `version_approvals`, moves a `draft` or `shared` version to `'awaiting_client'`, and logs `'builder_approved'`.
- **Dashboard view (`builder_dashboard_projects`):** `awaiting_client_answers` now counts `question_rounds` with `status = 'sent'`, and `shared_draft_count` counts `final_briefs` with `status = 'shared'`.
