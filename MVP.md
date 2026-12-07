# BriefReady: MVP Specification

BriefReady converts vague client instructions into a project brief that the builder and client both approve before development starts. Every requirement traces to the client's own words, every change is reviewed by the builder, and the final brief becomes Final only when both parties approve the same version.

This file is the build specification for the MVP. It is derived from the full PRD (`docs/PRD.md`) and is the source of truth for what gets built first.

**Core cycle**

Vague client request -> AI analysis -> editable brief -> builder clarification -> client response -> AI reconciliation -> builder review -> updated brief -> final professional brief -> mutual approval -> export.

---

## 1. MVP goal

Ship one complete, working flow from a pasted client request to a mutually approved, exportable brief. Real persistence, real AI calls, no simulated steps.

**Three differentiators that must be visible in the demo**

1. **Evidence-backed requirements:** every Confirmed or Unclear item carries a verbatim quote from the original request. Missing items carry none.
2. **Builder-directed clarification:** the builder chooses what to ask. AI drafts questions from a short intent, or the builder writes them manually.
3. **AI reconciliation and scope-change detection:** client answers become proposed changes (clarification, addition, modification, rejection). Nothing is applied until the builder accepts.

---

## 2. Scope

### In scope (P0)

- Shared-password builder login; all builder routes protected
- Create project, paste original request (read-only after save)
- AI analysis: Confirmed / Unclear / Missing, evidence quotes, vague terms, open decisions
- Two-panel workspace: original request on the left, editable brief on the right, evidence highlighting
- Manual add, edit, reclassify, flag requirements
- Questions: AI-drafted from intent or manual; priority; required flag; preview
- Token-based client link, no login, only flagged questions
- Client answers: text, options, reference URLs, extra note
- AI reconciliation with four change types; accept / reject / edit-then-accept
- Brief snapshots and before/after comparison
- Final Professional Brief: AI wording pass, builder edit
- Mutual approval: builder approves, client approves / requests changes / rejects, versioning, locking, reopen
- Read-only client view of the updated and final brief
- Markdown and PDF export, only for a Final version
- Debugging and deployment on Vercel + Supabase

### Out of scope

Teams and roles, real-time collaboration, audio transcription, cost and timeline estimation, e-signatures, notifications and reminders, PM integrations, multiple AI agents, analytics dashboards, enterprise version control.

### Only if time remains

Revoke-link UI, Word (.docx) export, polish (loading skeletons, mobile tweaks, seeded demo project).

---

## 3. Screens

The app has four primary screens. Everything else is a tab, drawer or modal.

| # | Screen | Route | Contents |
|---|---|---|---|
| 1 | Create Project | `/` | Project list, new project form (name + pasted request), password prompt (modal) |
| 2 | Builder Workspace | `/projects/[id]` | Left panel: original request. Tabs: Brief, Questions, Responses, Updated Brief, Final Brief. Drawer: "Ask about this". Modals: question preview, generate link, reopen confirmation |
| 3 | Change Review | `/projects/[id]/review` | One card per proposed change: Accept / Reject / Edit-then-accept, then Apply |
| 4 | Client Portal | `/c/[token]` | Questions form, or read-only updated brief, or final brief with Approve / Request changes / Reject |

**Final Brief tab (builder):** Finalise button (gated), editable draft with requirement IDs beside each item, Approve and Send, version selector with builder and client approval shown separately, client feedback panel, Create New Version, Reopen, approval history, export menu (enabled only when Final).

---

## 4. Non-negotiable rules

1. Never invent requirements. Never present an assumption as confirmed.
2. The original request is stored once and never modified.
3. Every AI-extracted Confirmed or Unclear item has a quote that exists verbatim in the original request.
4. Missing means unresolved information. Missing items never enter the deliverables checklist or agreed scope until resolved.
5. AI proposes; the builder decides. No AI output is applied automatically.
6. A snapshot of the brief is saved before any change is applied.
7. Requirement classification (Confirmed, Unclear, Missing) is separate from change-review status (Pending, Accepted, Rejected).
8. Rejection applies only to an existing Confirmed or Unclear requirement or an accepted addition. A Missing item the client says is not needed is a Clarification resolved as Not required.
9. A version becomes Final only when builder and client have both approved that exact version. This check is backend code, never AI.
10. Viewing, opening or downloading never counts as approval.
11. Client endpoints return only allow-listed fields. No IDs, classifications or builder notes.
12. A failed or invalid AI response never changes or deletes existing data.

---

## 5. Tech stack

| Layer | Choice |
|---|---|
| Framework | Next.js (App Router), React, TypeScript |
| UI | Tailwind CSS, shadcn/ui |
| Backend | Next.js route handlers (no separate service) |
| Database | Supabase PostgreSQL (accessed server-side with the service-role key) |
| AI | One LLM API with structured JSON output |
| Validation | Zod (schema checks) plus custom semantic checks |
| Auth | Shared password -> signed httpOnly session cookie (builder only) |
| Client access | Random 32-byte tokens, stored as SHA-256 hashes |
| Export | Markdown generated server-side; PDF via print stylesheet |
| Hosting | Vercel + Supabase |

The browser never calls Supabase or the AI provider directly.

---

## 6. Repository structure

```
briefready/
├── app/
│   ├── page.tsx                      # Create Project + login modal
│   ├── projects/[id]/page.tsx        # Builder Workspace (tabs)
│   ├── projects/[id]/review/page.tsx # Change Review
│   ├── c/[token]/page.tsx            # Client Portal
│   └── api/
│       ├── auth/login/route.ts
│       ├── auth/logout/route.ts
│       ├── projects/route.ts
│       ├── projects/[id]/route.ts
│       ├── projects/[id]/analyse/route.ts
│       ├── projects/[id]/requirements/route.ts
│       ├── projects/[id]/questions/route.ts
│       ├── projects/[id]/links/route.ts
│       ├── projects/[id]/responses/route.ts
│       ├── projects/[id]/reconcile/route.ts
│       ├── projects/[id]/apply/route.ts
│       ├── projects/[id]/snapshots/route.ts
│       ├── projects/[id]/finalise/route.ts
│       ├── projects/[id]/final/route.ts
│       ├── projects/[id]/final/export/route.ts
│       ├── projects/[id]/final-versions/route.ts
│       ├── final-versions/[vid]/builder-approve/route.ts
│       ├── final-versions/[vid]/new-version/route.ts
│       ├── final-versions/[vid]/reopen/route.ts
│       ├── requirements/[id]/route.ts
│       ├── questions/generate/route.ts
│       ├── questions/[id]/route.ts
│       ├── proposals/[id]/route.ts
│       ├── links/[id]/revoke/route.ts
│       └── public/
│           ├── links/[token]/route.ts
│           ├── links/[token]/submit/route.ts
│           ├── briefs/[token]/route.ts
│           ├── briefs/[token]/approve/route.ts
│           ├── briefs/[token]/request-changes/route.ts
│           ├── briefs/[token]/reject/route.ts
│           └── briefs/[token]/export/route.ts
├── components/                       # UI components (workspace, cards, drawers, modals)
├── lib/
│   ├── ai/                           # LLM client, prompts, one file per operation
│   ├── validation/                   # Zod schemas + semantic checks (quotes, IDs)
│   ├── db/                           # Supabase server client, queries
│   ├── auth/                         # password check, session cookie
│   ├── tokens/                       # token generation + hashing
│   ├── approval/                     # state machine + Final check (transaction)
│   └── export/                       # markdown renderer, print styles
├── middleware.ts                     # builder session guard
├── supabase/migrations/001_init.sql
├── docs/PRD.md
├── tests/                            # unit + end-to-end checks
├── .env.example
└── README.md
```

---

## 7. Environment variables

```
BUILDER_PASSWORD=
SESSION_SECRET=
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
LLM_API_KEY=
LLM_MODEL=
APP_BASE_URL=
```

None of these may use the `NEXT_PUBLIC_` prefix, appear in the client bundle, or be logged.

---

## 8. Data model

Run as `supabase/migrations/001_init.sql`.

```sql
create table projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  original_request text not null,
  overview text,
  vague_terms jsonb default '[]',
  decisions jsonb default '[]',
  status text default 'draft', -- draft|clarifying|reconciling|updated|finalised
  created_at timestamptz default now()
);

create table requirements (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references projects on delete cascade,
  req_key text not null,                          -- R1, R2...
  kind text not null,                             -- feature|deliverable|constraint|deadline|responsibility|decision
  description text not null,
  category text not null,                         -- confirmed|unclear|missing (classification only)
  evidence_quote text,                            -- null for missing
  evidence_source text default 'original',        -- original|client_response|builder
  clarification_note text,
  is_new_scope boolean default false,
  scope_outcome text default 'active',            -- active|not_required|removed_by_client
  edited_by_builder boolean default false,
  flagged boolean default false,
  created_at timestamptz default now(),
  unique (project_id, req_key)
);

create table questions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references projects on delete cascade,
  requirement_id uuid references requirements on delete cascade not null,
  text text not null,
  context text,
  answer_type text default 'text',                -- text|single_choice|multi_choice
  options jsonb default '[]',
  is_required boolean default true,
  priority text default 'medium',                 -- high|medium|low
  source text default 'manual',                   -- ai|manual
  builder_intent text,
  position int default 0
);

create table share_links (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references projects on delete cascade,
  token_hash text unique not null,
  kind text not null,                             -- questions|brief|final
  round int default 1,
  question_ids uuid[] default '{}',
  revoked boolean default false,
  submitted_at timestamptz,
  created_at timestamptz default now()
);

create table responses (
  id uuid primary key default gen_random_uuid(),
  link_id uuid references share_links on delete cascade,
  question_id uuid references questions,          -- null for the free-form note
  answer_text text,
  selected_options jsonb default '[]',
  reference_urls jsonb default '[]',
  created_at timestamptz default now()
);

create table change_proposals (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references projects on delete cascade,
  link_id uuid references share_links,
  requirement_id uuid references requirements,    -- null for addition
  change_type text not null,                      -- clarification|addition|modification|rejection
  previous_text text,
  proposed_text text,
  supporting_quote text not null,
  reason text not null,
  status text default 'pending',                  -- pending|accepted|rejected
  final_text text,                                -- set when edited before accepting
  resolution text default 'specified'             -- specified|not_required (clarification only)
);

create table brief_snapshots (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references projects on delete cascade,
  version int not null,
  label text,                                     -- initial|before-round-1|after-round-1
  content jsonb not null,
  created_at timestamptz default now()
);

create table final_briefs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references projects on delete cascade,
  version int not null,
  status text default 'draft',                    -- draft|awaiting_client|changes_requested|rejected|final|superseded
  content jsonb not null,                         -- sections[] with items + requirement_ids
  markdown text,
  snapshot_id uuid references brief_snapshots,
  client_link_id uuid references share_links,
  parent_version_id uuid references final_briefs,
  created_at timestamptz default now(),
  finalised_at timestamptz,
  unique (project_id, version)
);

create table version_approvals (
  id uuid primary key default gen_random_uuid(),
  version_id uuid references final_briefs on delete restrict not null,
  role text not null,                             -- builder|client
  approver_name text,
  link_id uuid references share_links,
  approved_at timestamptz default now(),
  unique (version_id, role)
);

create table version_feedback (
  id uuid primary key default gen_random_uuid(),
  version_id uuid references final_briefs on delete restrict not null,
  kind text not null,                             -- changes_requested|rejected
  comment text,                                   -- required for changes_requested
  author_name text,
  link_id uuid references share_links,
  created_at timestamptz default now()
);

create table approval_log (                       -- append-only history
  id bigserial primary key,
  project_id uuid references projects on delete cascade,
  version_id uuid references final_briefs,
  actor text not null,                            -- builder|client|system
  event text not null,                            -- version_created|builder_approved|changes_requested|rejected|client_approved|finalised|reopened|superseded
  created_at timestamptz default now()
);
```

---

## 9. API

All builder routes require the session cookie (401 otherwise). Public routes use the token.

### Builder

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/auth/login` | Check shared password, set session cookie (public, attempt-limited) |
| POST | `/api/auth/logout` | Clear session |
| POST | `/api/projects` | Create project |
| GET | `/api/projects/:id` | Project + requirements + questions |
| POST | `/api/projects/:id/analyse` | AI analysis, save requirements and initial snapshot |
| PATCH | `/api/requirements/:id` | Edit, reclassify, flag |
| POST | `/api/projects/:id/requirements` | Manual add (evidence source builder, no quote) |
| DELETE | `/api/requirements/:id` | Delete |
| POST | `/api/questions/generate` | AI draft from `requirementId` + `intent` (not saved) |
| POST | `/api/projects/:id/questions` | Create question (manual or accepted AI draft) |
| PATCH / DELETE | `/api/questions/:id` | Edit or delete |
| POST | `/api/projects/:id/links` | Generate link (`kind`), URL returned once |
| POST | `/api/links/:id/revoke` | Revoke |
| GET | `/api/projects/:id/responses` | Answers grouped by question |
| POST | `/api/projects/:id/reconcile` | AI reconcile, snapshot, save proposals |
| PATCH | `/api/proposals/:id` | Accept, reject, edit |
| POST | `/api/projects/:id/apply` | Apply accepted proposals, save after-snapshot |
| GET | `/api/projects/:id/snapshots` | For diff view |
| POST | `/api/projects/:id/finalise` | Gate check, AI wording pass, save draft final brief |
| PATCH | `/api/projects/:id/final` | Edit draft wording (Draft only, 409 once approved) |
| POST | `/api/final-versions/:vid/builder-approve` | Builder approval: lock version, create client link |
| POST | `/api/final-versions/:vid/new-version` | Create next Draft after changes requested or rejection |
| POST | `/api/final-versions/:vid/reopen` | Reopen a Final version, creates new Draft |
| GET | `/api/projects/:id/final-versions` | Versions, approvals, feedback, log |
| GET | `/api/projects/:id/final/export?format=md\|pdf` | Download; 403 unless Final |

### Client (token-based, allow-listed output)

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/public/links/:token` | Questions and context only |
| POST | `/api/public/links/:token/submit` | Save responses (idempotent) |
| GET | `/api/public/briefs/:token` | Read-only updated brief, or the final-brief version |
| POST | `/api/public/briefs/:token/approve` | Client approval (name + confirmation); 409 unless Awaiting client |
| POST | `/api/public/briefs/:token/request-changes` | Save change-request comment |
| POST | `/api/public/briefs/:token/reject` | Reject with optional reason |
| GET | `/api/public/briefs/:token/export?format=md\|pdf` | Client download; 403 unless Final |

---

## 10. AI operations

Four calls, all server-side. Shared rules in every prompt: use only the provided text, never invent requirements, copy evidence verbatim, classify as Unclear or Missing when unsure, return JSON only.

**Pipeline for every call:** persist inputs -> call model with schema -> parse JSON -> Zod validate -> semantic validate -> on failure retry once with the error message -> on second failure return a recoverable error. Nothing is written until validation passes.

### 10.1 Analyse

Input: original request. Output:

```json
{
  "overview": "string (supported facts only, else 'To be confirmed')",
  "requirements": [
    {
      "kind": "feature|deliverable|constraint|deadline|responsibility|decision",
      "description": "string",
      "category": "confirmed|unclear|missing",
      "evidence_quote": "verbatim substring of request, or null if missing",
      "clarification_note": "string|null (required for unclear and missing)"
    }
  ],
  "vague_terms": ["string"],
  "unresolved_decisions": ["string"]
}
```

Semantic checks: quote is a substring of the original (whitespace and case normalised); Missing items have no quote. Failing items are discarded or downgraded to Missing, and the builder is told. The server assigns IDs (R1, R2, ...).

### 10.2 Generate question

Input: requirement (text, category, evidence) and builder intent. Output:

```json
{
  "question": "string, plain client-friendly language",
  "context": "one sentence explaining why we are asking",
  "answer_type": "text|single_choice|multi_choice",
  "options": ["string"]
}
```

### 10.3 Reconcile

Input: original request, current requirements, questions with linked requirement IDs, client answers, extra notes. Output: proposals only, never a rewritten brief.

```json
{
  "proposals": [
    {
      "change_type": "clarification|addition|modification|rejection",
      "requirement_id": "R4 or null for addition",
      "previous_text": "string|null",
      "proposed_text": "string|null (null for rejection)",
      "supporting_quote": "verbatim substring of a client answer",
      "reason": "string",
      "resolution": "specified|not_required"
    }
  ]
}
```

Semantic checks: quote is a substring of a client answer; `requirement_id` exists; additions have a null ID; a rejection never targets a Missing requirement (it becomes a Clarification with `resolution: not_required`); no proposals for blank or non-committal answers; maximum about 15 proposals.

### 10.4 Finalise brief (wording only)

Input: all active requirements with classification, scope outcome, evidence and client quotes. Output:

```json
{
  "title": "string",
  "summary": "string (supported facts only)",
  "sections": [
    {
      "heading": "Scope|Deliverables|Constraints|Timeline|Responsibilities|Out of scope|Open items",
      "items": [{ "text": "professional wording", "requirement_ids": ["R1"] }]
    }
  ]
}
```

Semantic checks: every `requirement_id` exists; every active Confirmed requirement appears at least once; Unclear and Missing items appear only under Open items as "To be confirmed"; Not required and removed items appear only under Out of scope; no item without IDs; numbers and proper nouns must appear in the source requirements.

---

## 11. Approval state machine

All transitions run in backend code. The AI is never involved.

| Status | Meaning | Text | Next |
|---|---|---|---|
| Draft | Builder editing, no approvals, no client link | Editable | Awaiting client |
| Awaiting client | Builder approved, client link active | Locked | Final, Changes requested, Rejected |
| Changes requested | Client left comments | Locked | Superseded (builder creates new version) |
| Rejected | Client rejected, reason optional | Locked | Superseded (builder creates new version) |
| Final | Builder and client approved the same version | Locked | Superseded (builder reopens) |
| Superseded | Replaced by a newer version | Locked, view-only | none |

**Rules**

1. One approval row per role per version (unique constraint).
2. A new version copies content only, never approvals. Any revision restarts the cycle.
3. The client can act only on a version in Awaiting client, through the token bound to that exact version. Any other state returns 409.
4. **Final check, one database transaction:** the version is the active version and Awaiting client, and a builder approval and a client approval both exist for this version ID. Otherwise nothing changes.
5. Only one non-superseded version exists per project. Old versions and approvals are never edited or deleted.
6. Export endpoints return 403 unless the active version is Final.
7. Every transition appends a row to `approval_log`.

---

## 12. Security

- Builder auth: shared password from `BUILDER_PASSWORD`, constant-time comparison, signed httpOnly, Secure, SameSite=Lax cookie. Middleware guards builder pages and every `/api` route except `/api/auth/login` and `/api/public/*`. Login attempts are rate-limited.
- Client tokens: 32 random bytes (base64url), only the SHA-256 hash stored. One token per link; each final-brief version gets its own token.
- Client endpoints return hand-built DTOs, never raw database rows.
- Validate and sanitise all input with Zod; accept only `http(s)` reference URLs; render user text as text, never raw HTML.
- Supabase service-role key and LLM key exist only in server environment variables.
- The client's typed name is recorded for audit but is not identity verification: anyone holding the link can act. Links are secret and per-version.

---

## 13. Build plan

Total planned effort is about 11.25 h: 8.75 h build, 1.5 h buffer, 1 h polish. Drop polish first, then Word export, if behind.

### Phase 1: Setup and password gate (1 h)
- [ ] Next.js app, Tailwind, shadcn/ui, Supabase project, run migration
- [ ] `.env.example`, LLM helper with Zod and one retry
- [ ] Login route, session cookie, `middleware.ts`
- [ ] First Vercel deploy

### Phase 2: Analyse and workspace (1.5 h)
- [ ] Create project form, store original request
- [ ] Analyse route with quote validation
- [ ] Two-panel workspace with evidence highlighting
- [ ] Edit, reclassify, add, delete, flag requirements

### Phase 3: Questions and client link (1.25 h)
- [ ] AI question draft from intent, manual question, priority, required flag
- [ ] Preview modal
- [ ] Token generation and link modal

### Phase 4: Client portal (1 h)
- [ ] Load questions through token, allow-listed DTO
- [ ] Answer form (text, options, URLs, extra note), idempotent submit

### Phase 5: Reconcile and review (1.25 h)
- [ ] Responses tab, reconcile route with validation
- [ ] Change Review screen: accept, reject, edit-then-accept
- [ ] Apply route with before-snapshot

### Phase 6: Updated brief (0.75 h)
- [ ] Before/after comparison against snapshot
- [ ] Read-only client view of the updated brief

### Phase 7: Final brief, mutual approval and export (2 h)
- [ ] Finalise gate and wording route with validation
- [ ] Editable draft, builder approve and send
- [ ] Client approve, request changes, reject
- [ ] New version, reopen, Final check transaction, approval log
- [ ] Export gate, Markdown download, PDF print stylesheet

### Buffer (1.5 h, reserved)
- [ ] Production deploy, one full end-to-end run on the deployed URL, bug fixes

### Polish (1 h, optional)
- [ ] Seeded demo project, loading skeletons, error states, mobile client view, copy-link button

---

## 14. Definition of done

| Area | Criterion |
|---|---|
| Analysis | Every AI-extracted Confirmed/Unclear item has a verbatim quote; no Missing item has a quote or appears in the checklist or scope |
| Source | Original request is byte-identical after the full flow |
| Questions | Every question links to one requirement |
| Client link | Network response contains no requirement IDs, categories or builder notes |
| Responses | Each stored answer maps to the correct question and requirement |
| Reconcile | Additions never overwrite requirements; clarifications never create new ones; dismissed Missing items resolve as Not required, not Rejection |
| Apply | Nothing changes until the builder accepts; a snapshot exists before the first change |
| Statuses | Classification and review status are separate fields |
| Failure | Invalid or failed AI output shows an error with retry and leaves data intact |
| Builder auth | Without the session, builder pages redirect and builder APIs return 401; client links work without it |
| Mutual approval | Final is set only when builder and client approvals exist for the same version ID, in one transaction |
| Revision | A new version has zero approvals and a new link; the old version is Superseded with history kept |
| Locking | Approved and Final versions reject edits (409); only the builder can reopen |
| Export | Markdown and PDF return 403 unless the version is Final |
| Secrets | Service-role and LLM keys appear in no client bundle, response or log |

---

## 15. Test scenarios

1. **Happy path:** run the full cycle with the sample data below.
2. **Evidence integrity:** every Confirmed/Unclear quote exists in the original; Missing items have none.
3. **Fabricated-evidence guard:** mock an AI response with a made-up quote; it is discarded and the builder is warned.
4. **Client isolation:** inspect `/api/public/links/:token`; no IDs, categories or notes.
5. **Approval gate:** after reconcile, the brief is unchanged until Apply.
6. **Rejection vs Not required:** "No tracking needed" for a Missing item gives a Clarification resolved as Not required; "We don't need user login" gives a Rejection of R2.
7. **Status separation:** reject one proposal and accept another; classifications unchanged until Apply.
8. **Finalise gate:** disabled with a Pending proposal or unanswered question.
9. **Wording-only guard:** a mocked final brief that adds a feature or drops a Confirmed requirement is rejected, retried once, existing data untouched.
10. **No implicit approval:** open, scroll and attempt download as client before Final; no approval record, exports return 403.
11. **Change-request cycle:** client requests changes on v1; builder creates v2; v1 Superseded, v2 has zero approvals and a new link; the old link returns 409; both approving v2 makes it Final.
12. **Rejection:** client rejects v1 with and without a reason; no Final, exports blocked.
13. **Locking and reopen:** editing a Final version returns 409; reopen creates a new Draft and preserves the old Final as Superseded.
14. **Backend enforcement:** call approve and export endpoints directly with a wrong version, a superseded token, and a mocked AI response claiming approval; all rejected. Run the cycle with the AI disabled.
15. **Builder auth and key exposure:** protected routes return 401 without a session; no secret appears in the client bundle.

---

## 16. Sample data and demo

**Sample request**

> I need an e-commerce website for my clothing brand. It should have a modern UI, user login, product browsing and payment integration. It should be completed as soon as possible.

**Expected analysis**

| ID | Requirement | Category | Evidence |
|---|---|---|---|
| R1 | E-commerce website for clothing brand | Confirmed | "e-commerce website for my clothing brand" |
| R2 | User login | Confirmed | "user login" |
| R3 | Product browsing | Confirmed | "product browsing" |
| R4 | Modern UI | Unclear | "modern UI" |
| R5 | Payment integration | Unclear | "payment integration" |
| R6 | Delivery deadline | Unclear | "completed as soon as possible" |
| R7 | Cart and checkout flow | Missing | none |
| R8 | Shipping and order tracking | Missing | none |
| R9 | Responsibility for adding and updating products | Missing | none |
| R10 | Budget and brand assets | Missing | none |

**Sample questions**

| # | Req | Source | Question |
|---|---|---|---|
| Q1 | R5 | AI (intent: ask which gateway, is UPI required) | Which payment provider would you like to use, and should customers be able to pay by UPI? |
| Q2 | R6 | Manual | By what date do you need the website to go live? |
| Q3 | R4 | AI (intent: ask for reference sites) | Can you share one or two websites whose look and feel you like? |
| Q4 | R8 | Manual | Will you handle shipping yourself, or should the site show order tracking to customers? |
| Q5 | R9 | Manual | Who will add and update products after launch? |

**Sample client answers**

- Q1: "Razorpay. Yes, UPI and cards."
- Q2: "Within 4 weeks, ideally before 15 January."
- Q3: two reference links, "clean and minimal like these."
- Q4: "We'll handle shipping manually. No tracking needed."
- Q5: "I will add and update the products myself."
- Extra note: "Login should also work with Google. I'd also like a simple admin dashboard where I can see monthly sales analytics."

**Expected reconciliation**

| # | Type | Req | Result |
|---|---|---|---|
| 1 | Clarification | R5 | Razorpay with UPI and card payments |
| 2 | Clarification | R6 | Go-live within 4 weeks, target before 15 January |
| 3 | Clarification | R4 | Clean, minimal style per the client's two reference sites |
| 4 | Clarification (Not required) | R8 | Shipping and tracking resolved as not required; stays out of scope |
| 5 | Modification | R2 | User login including Google sign-in |
| 6 | Addition | none | New scope: admin dashboard with monthly sales analytics |
| 7 | Clarification | R9 | Client is responsible for adding and updating products (no scope added) |

The admin dashboard must come back as an Addition, not folded into R9.

**Demo sequence (about 6 minutes)**

1. Show the vague request (30 s)
2. Analyse, show classification, click "modern UI" to highlight its evidence (45 s)
3. Edit one requirement, show the original is locked (45 s)
4. Flag payment, generate an AI question, write one manual question, generate the link (60 s)
5. Open the client link on a second window or phone, submit answers (45 s)
6. Reconcile, show the change cards, highlight the admin dashboard as new scope (60 s)
7. Accept most, edit one, reject one, apply (30 s)
8. Show the updated brief with before/after (30 s)
9. Finalise, approve and send, request one change on the client link, create v2, approve on both sides, show Final status and download the PDF (60 s)

**Demo safeguards:** seed a fallback project with pre-generated results, record a backup screen capture, run the full flow twice before presenting, and show a loading indicator during AI calls.

---

## 17. Getting started

```bash
git clone <repo-url>
cd briefready
npm install
cp .env.example .env.local     # fill in values
# run supabase/migrations/001_init.sql in the Supabase SQL editor
npm run dev
```

Deploy: connect the repo to Vercel, add the environment variables, and redeploy.

**Branching:** work on `main` with small commits per phase (`phase-1-setup`, `phase-2-analyse`, and so on). Tag `v0.1-mvp` once the Definition of done in section 14 passes on the deployed URL.

---

## 18. Portal link, question rounds, and shareable drafts update

Additive update to sections 2, 8, and 11 (implemented in `supabase/migrations/002_portal_rounds_drafts.sql`):

- **Single project portal link:** Instead of generating separate links per question round or brief version, each project has one active `share_links` row (`kind = 'portal'`, enforced by `one_active_portal_link`).
- **Question rounds (`question_rounds`):** Clarification questions, client responses, and AI change proposals are grouped by `round_id` (`draft -> sent -> answered`, with at most one active `draft` or `sent` round per project).
- **Multiple shareable drafts:** A builder can share a `draft` final brief for client feedback (`status = 'shared'`, optional `note_to_client`, `shared_at`) before approving it. Clients can leave `'comment'` feedback on shared drafts; `create_next_draft` supersedes the prior version and opens a new editable `draft`; `builder_approve` locks the version into `'awaiting_client'`.
- **Mutual approval unchanged:** A version still becomes `Final` only when both `builder` and `client` approvals exist for that exact `version_id` via `finalise_version()`.
