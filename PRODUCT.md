# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js (App Router), React, TypeScript, Tailwind CSS, shadcn/ui, Supabase PostgreSQL (server-side service-role access), Zod, Vercel (per `MVP.md`, confirmed).

## Users

- **Primary (Builder):** Solo/freelance builders and small agencies scoping software and web projects from vague client inputs.
- **Secondary (Client):** Clients reviewing targeted clarification questions, updated briefs, and final briefs through a no-login token-based portal (`/c/[token]`).

## Product Purpose

Turn vague client requests into an evidence-backed project brief that both the builder and client mutually approve before development starts, with real persistence, real AI calls, and exportable Final briefs.

## Positioning

- **Verbatim evidence:** Every Confirmed or Unclear requirement carries a verbatim quote from the original request; Missing items carry none and stay out of agreed scope until resolved.
- **Builder-directed AI:** AI drafts questions and proposes reconciliation changes (clarification, addition, modification, rejection), but nothing is applied until the builder accepts.
- **Deterministic mutual approval:** A brief becomes Final only when backend code verifies both builder and client have approved that exact version.

## Operating Context

- **Core cycle:** Vague client request → AI analysis → editable brief → builder clarification → client response → AI reconciliation → builder review → updated brief → final professional brief → mutual approval → Markdown/PDF export.
- **Primary surfaces:**
  - Create Project & login modal (`/`)
  - Builder Workspace (`/projects/[id]`): two-panel view (immutable original request on left; Brief, Questions, Responses, Updated Brief, Final Brief tabs on right; "Ask about this" drawer)
  - Change Review (`/projects/[id]/review`): per-proposal Accept / Reject / Edit-then-accept cards and Apply
  - Client Portal (`/c/[token]`): token-gated, no-login view for flagged questions, read-only updated brief, or final brief approval/changes/rejection

## Capabilities and Constraints

- **Confirmed P0 scope:** Shared-password builder auth (httpOnly session cookie); immutable original request; AI analysis (Confirmed / Unclear / Missing, verbatim quotes, vague terms, open decisions); manual requirement editing; AI-drafted or manual questions; 32-byte SHA-256 hashed client tokens; AI reconciliation with snapshots before apply; Final Brief wording pass, versioning, locking, reopen; server-side Markdown and print-stylesheet PDF export gated to Final versions.
- **Out of scope for MVP:** Teams/roles, real-time collaboration, audio transcription, cost/timeline estimation, e-signatures, notifications, PM integrations, multiple AI agents, analytics dashboards, enterprise VCS.
- **Non-negotiable rules:** Never invent requirements or present assumptions as confirmed; original request is never modified; Missing items never enter agreed scope until resolved; AI failures never mutate existing data; client endpoints return only allow-listed fields (no internal IDs, classifications, or builder notes); viewing/downloading never counts as approval.

## Brand Commitments

- **Name:** BriefReady

## Evidence on Hand

- [MVP.md](MVP.md) — MVP build specification derived from `docs/PRD.md` (note: `docs/PRD.md` is referenced in `MVP.md` but not present in the repository).
- [README.md](README.md) — Project summary.
- [LICENSE](LICENSE) — Repository license.
- **Absences:** No implemented application code, visual assets, testimonials, case studies, or pricing/deployment claims exist yet; future work must not fabricate them.

## Product Principles

1. **Evidence before assumption:** Ground every confirmed or unclear requirement in the client's exact words and surface missing information explicitly.
2. **Builder decides, AI proposes:** Keep AI in an assistive role—drafting and proposing—while the builder retains full editorial and approval control.
3. **Immutable audit trail:** Preserve the original request untouched and snapshot the brief before any applied change.
4. **Strict client boundary:** Keep the client portal frictionless (no login) while exposing only allow-listed, client-appropriate fields.
5. **Deterministic finalization:** Enforce mutual approval and export gating in backend code, never by AI judgment or passive viewing.
