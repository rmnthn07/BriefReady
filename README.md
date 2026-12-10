<div align="center">

# BriefReady

**Turn messy, vague client messages into evidence-backed, mutually approved project briefs before development starts.**

BriefReady is an AI-assisted project scoping and client alignment platform for software builders and agencies. It extracts verbatim-grounded requirements, manages builder-directed clarification rounds through a no-login client portal, reconciles client answers into reviewable change proposals, and locks final briefs only after deterministic dual-key approval.

[![Next.js](https://img.shields.io/badge/Next.js-15-000000?style=flat-square&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3FCF8E?style=flat-square&logo=supabase&logoColor=white)](https://supabase.com/)
[![Zod](https://img.shields.io/badge/Zod-4.6-3E67B1?style=flat-square&logo=zod&logoColor=white)](https://zod.io/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=flat-square)](LICENSE)
[![Live Demo](https://img.shields.io/badge/Demo-Live_on_Vercel-000000?style=flat-square&logo=vercel&logoColor=white)](https://brief-ready-x-man.vercel.app/)

[Live App](https://brief-ready-x-man.vercel.app/) · [Demo Login](#judge--demo-login) · [Architecture](#architecture) · [Installation](#installation) · [API Reference](#api-reference)

</div>

---

**Live App:** [https://brief-ready-x-man.vercel.app/](https://brief-ready-x-man.vercel.app/)

## Judge & Demo Login

You can try the live app right away using this disposable demo account (pre-loaded with a sample client and project):

- **URL:** [https://brief-ready-x-man.vercel.app/login](https://brief-ready-x-man.vercel.app/login)
- **Email:** `judge@briefready.app`
- **Password:** `BriefReadyDemo2026!`

### Quick 3-Minute Walkthrough

1. **Open the sample project** (or click **+ New Project** and paste any client request).
2. **Analyse the request:** Click **Analyse request** to sort requirements into **Confirmed**, **Unclear**, and **Missing**. Click any Confirmed or Unclear item to see the exact quote highlighted in the original message.
3. **Ask the client:** Open the **Questions** tab, draft a question (with AI or manually), and click **Send** to get a client portal link (`/c/...`).
4. **Answer as the client:** Open that link in a new Private/Incognito window (no client login needed), answer the questions, and submit.
5. **Review changes:** Back in the builder workspace, open **Responses**, click **Reconcile**, review each proposed change (Accept, Edit, or Reject), and click **Apply**.
6. **Mutual approval & export:** Open **Final Brief**, click **Create Draft**, click **Approve & Send**, then open the client portal link again and click **Approve**. Once both sides approve the exact same version, it locks as **Final** and unlocks **Markdown** and **PDF** export.

---

## What Is Built & Working

- **Builder accounts & dashboard:** Sign up, sign in, manage clients, and view Overview, Projects, Insights, Requirements, Approvals, Settings, and Help pages with real database data.
- **Locked original request:** Once a project is created, the client's original message is saved and cannot be altered.
- **Evidence-backed requirements:** AI extracts requirements into Confirmed, Unclear, and Missing. Every Confirmed or Unclear item must carry an exact quote from the client's message; if a quote cannot be verified, it is moved to Missing.
- **Interactive highlighting:** Clicking a requirement highlights its supporting quote in the original request (and clicking highlighted text selects the requirement).
- **Builder-directed questions:** Builders choose what to ask, draft plain-language questions (manually or with AI), preview how the client will see them, and send them in rounds.
- **No-login client portal:** Clients open a single private link to answer questions, view draft briefs, request changes, reject, or approve—without creating an account.
- **AI reconciliation & change review:** Client answers become proposed clarifications, additions, modifications, or rejections. Nothing updates the brief until the builder accepts or edits it, and snapshots are saved before and after every round.
- **Final brief & dual-key approval:** AI helps format the final brief, builders can edit drafts and share them for feedback, and a version only becomes **Final** after both builder and client approve that exact version.
- **Version history & reopen:** Builders can create new versions when changes are requested or reopen a Final brief into a new draft.
- **Gated exports:** Markdown download and print-to-PDF are blocked until the brief is **Final**.

### Known Limitations

- **Word (`.docx`) export** is not built yet (Markdown and print-to-PDF are available).
- **PDF export** currently opens a browser print view of the brief text rather than a custom-styled PDF file.
- **Free-tier AI limits:** Heavy back-to-back AI calls may occasionally hit rate limits, and if the AI returns unverified output twice in a row, the action stops safely without changing any saved data.

---

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Screenshots & Demo](#screenshots--demo)
- [Architecture](#architecture)
- [Project Structure](#project-structure)
- [Installation](#installation)
- [Environment Variables](#environment-variables)
- [Usage & API Reference](#usage--api-reference)
- [Testing](#testing)
- [Contributing](#contributing)
- [License](#license)
- [Credits](#credits)

---

## Overview

### Problem
Software agencies and solo builders frequently receive unstructured, ambiguous project requests over email, chat, or discovery calls. Turning those messages into an agreed scope usually involves manual copy-pasting, unverified assumptions, scattered follow-up emails, and "scope drift" once development begins.

### Solution
**BriefReady** enforces an evidence-first scoping workflow:
1. **Immutable Source of Truth:** The client's original message is locked at project creation and cannot be edited.
2. **Verified AI Extraction:** AI structures requirements into `Confirmed`, `Unclear`, and `Missing` categories, and backend verification ensures every `Confirmed` or `Unclear` item cites an exact verbatim quote from the original text.
3. **Human-in-the-Loop Control:** AI drafts clarification questions and proposes brief updates from client answers, but nothing enters the agreed brief until the builder explicitly accepts or edits it.
4. **Frictionless Client Alignment:** Clients review questions and draft briefs via a secure, no-login portal (`/c/[token]`), while backend code enforces deterministic dual-key approval before unlocking exports.

---

## Features

| Area | Capabilities |
|---|---|
| **Builder Dashboard** | Multi-page workspace (`Overview`, `Projects`, `Insights`, `Requirements`, `Approvals`, `Settings`, `Help`) with global search (`/api/search`) and notification tracking. |
| **Requirement Analysis** | Structured AI extraction (`lib/ai/analyse.ts`) with verbatim quote verification, automatic downgrade of unverified quotes to `Missing`, and bidirectional text highlighting (`lib/highlight/findRanges.ts`). |
| **Clarification Rounds** | Manual or AI-assisted question drafting (`lib/ai/question.ts`), client preview, round-based sending, and 32-byte SHA-256 hashed portal links (`lib/tokens/portalLink.ts`). |
| **Client Portal (`/c/[token]`)** | Token-gated, no-login view where clients answer open questions, review shared brief drafts, request changes, reject, or approve. |
| **AI Reconciliation & Review** | Converts client answers into typed `change_proposals` (`clarification`, `addition`, `modification`, `rejection`) with pre/post `brief_snapshots` and per-proposal Accept / Edit / Reject controls. |
| **Final Brief & Dual-Key Lock** | AI-assisted formatting (`lib/ai/finaliseWording.ts`), versioned drafts, `finalise_version()` database RPC locking once both builder and client approve, and reopen-to-draft support. |
| **Gated Exports** | Server-side Markdown (`.md`) download and print-ready HTML/PDF view via `/api/projects/[id]/final/export`, strictly blocked until status is `Final`. |
| **Security & Hardening** | HMAC-SHA256 `httpOnly` session cookies, Edge middleware CSRF/origin checks, strict CSP & security headers, RLS-locked Supabase tables, and DB-backed rate limiting. |

---

## Tech Stack

| Layer | Technology | Purpose |
|---|---|---|
| **Framework** | Next.js 15 (App Router) & React 19 | Server/client rendering, route handlers, and Edge middleware |
| **Language** | TypeScript 5.7 | End-to-end type safety across UI, API, AI, and DB layers |
| **Styling & Motion** | Tailwind CSS 3.4, Lucide React, Motion, GSAP | Responsive UI, icons, and interactive transitions |
| **Database & Auth** | Supabase PostgreSQL (`@supabase/supabase-js`, `@supabase/ssr`) | Relational persistence, RPCs, RLS protection, and optional Google OAuth PKCE |
| **Validation** | Zod 4.6 | Runtime validation for environment variables, API payloads, and AI JSON schemas |
| **AI Pipeline** | Google Gemini (`gemini-3.5-flash-lite`) & Groq (`openai/gpt-oss-120b`) | Structured JSON generation with schema enforcement, semantic checks, and fallback |
| **Security** | `bcryptjs`, Node `crypto`, DB-backed rate limiting | Password hashing, SHA-256 portal tokens, HMAC session signing, and abuse protection |
| **Testing** | Node.js Test Runner (`node --test` + `--experimental-strip-types`) | Zero-dependency unit and pipeline verification tests |

---

## Screenshots & Demo

- **Live Deployment:** [https://brief-ready-x-man.vercel.app/](https://brief-ready-x-man.vercel.app/) (see [Judge & Demo Login](#judge--demo-login) above for instant access).
- **Login Hero Media:** Included locally at [`public/media/login/`](public/media/login/).
- *(Static UI screenshots for the builder workspace and client portal are not yet committed to the repository; see the live demo for the full interactive walkthrough.)*

---

## Architecture

BriefReady keeps all database and AI credentials strictly on the server. The browser communicates only with Next.js Route Handlers, which enforce session or portal-token authorization before calling Supabase (via `service_role`) or the structured AI pipeline.

```mermaid
flowchart LR
    B["Builder Browser"] -->|"httpOnly Session Cookie"| MW["Next.js Edge Middleware\n(Auth + Origin/CSRF)"]
    C["Client Browser\n(/c/[token])"] -->|"32-byte Portal Token"| MW

    MW --> API["Next.js App Router\nAPI Handlers (/api/*)"]
    API --> RL["Rate Limiter\n(check_rate_limit RPC)"]
    API --> DB["Supabase PostgreSQL\n(service_role + RLS)"]
    API --> AI["AI JSON Pipeline\n(Zod + Quote Verification)"]

    AI -->|"Primary"| GEM["Google Gemini API"]
    AI -->|"Fallback / Alt"| GROQ["Groq API"]
```

### Core Scoping Workflow

```mermaid
stateDiagram-v2
    [*] --> OriginalRequest : "Project created (immutable)"
    OriginalRequest --> Analysed : "AI extracts Confirmed / Unclear / Missing"
    Analysed --> ClarificationSent : "Builder sends question round (/c/token)"
    ClarificationSent --> Reconciled : "Client submits answers -> AI proposals"
    Reconciled --> Analysed : "Builder reviews & applies (with snapshots)"
    Reconciled --> DraftBrief : "Create Final Brief draft"
    DraftBrief --> SharedWithClient : "Builder approves & shares"
    SharedWithClient --> DraftBrief : "Client requests changes / Reopen"
    SharedWithClient --> FinalLocked : "Both Builder & Client approve same version"
    FinalLocked --> [*] : "Markdown & PDF exports unlocked"
```

---

## Project Structure

```text
BriefReady/
├── app/
│   ├── (dashboard)/           # Authenticated builder pages (Overview, Projects, Clients, Insights, etc.)
│   ├── (workspace)/           # Project workspace & change review UI (/projects/[id], /review)
│   ├── api/                   # Server-only REST API route handlers (auth, projects, public portal, AI)
│   ├── c/[token]/             # No-login client portal page
│   ├── login/                 # Builder login & registration page
│   ├── globals.css
│   ├── layout.tsx
│   ├── not-found.tsx
│   └── robots.ts
├── components/
│   ├── auth/                  # Login/signup and OAuth UI components
│   ├── charts/                # Dashboard analytics visualizations
│   ├── portal/                # Client portal views (questions, brief review, approval actions)
│   ├── questions/             # Question builder & round management components
│   ├── ui/                    # Reusable UI primitives
│   ├── views/                 # Dashboard page view components
│   └── workspace/             # Split-pane workspace, highlighting, reconciliation, and final brief UI
├── lib/
│   ├── ai/                    # Structured JSON pipeline, Gemini/Groq callers, and task prompts/tests
│   ├── auth/                  # Password hashing, HMAC session cookies, and Supabase OAuth PKCE
│   ├── db/                    # Server-only Supabase client, TypeScript types, and query modules
│   ├── highlight/             # Verbatim quote range matching and unit tests
│   ├── security/              # HTTP helpers and DB-backed rate limiter
│   ├── tokens/                # Portal link generation and SHA-256 token hashing
│   ├── workspace/             # Brief ordering/navigation logic and unit tests
│   └── env.ts                 # Zod-validated server environment configuration
├── public/
│   └── media/login/           # Login hero video & poster assets
├── supabase/
│   ├── migrations/            # Ordered SQL migrations (001_init.sql -> 011_rate_limits.sql)
│   ├── README.md              # Database setup notes
│   └── seed.sql               # Optional development seed data
├── DATABASE.md                # Full PostgreSQL schema and ER documentation
├── MVP.md                     # MVP engineering specification
├── PRODUCT.md                 # Product scope and principles
├── middleware.ts              # Edge auth, CSRF origin check, and X-Robots-Tag headers
├── next.config.mjs            # Next.js config and strict security headers (CSP, HSTS, etc.)
└── package.json
```

---

## Installation

### Prerequisites

- **Node.js** `>= 22.0.0` (required for `node --experimental-strip-types` test execution and `@types/node ^22`)
- **npm** (comes with Node.js)
- A **Supabase** project ([supabase.com](https://supabase.com))
- An API key for **Google Gemini** and/or **Groq**

### Setup Steps

1. **Clone the repository:**
   ```bash
   git clone https://github.com/rmnthn07/BriefReady.git
   cd BriefReady
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and fill in your credentials (see [Environment Variables](#environment-variables)):
   ```bash
   cp .env.example .env.local
   ```

4. **Run Supabase database migrations:**
   Apply every SQL file in `supabase/migrations/` in **alphabetical order** (`001_init.sql` through `011_rate_limits.sql`) via the Supabase SQL Editor or the Supabase CLI (`npx supabase db push`).
   - *(Optional)* Load `supabase/seed.sql` after replacing `<hash>` with a valid `bcrypt` password hash.

5. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser.

6. **Build for production:**
   ```bash
   npm run build
   npm run start
   ```

---

## Environment Variables

All environment variables are validated at runtime by [`lib/env.ts`](lib/env.ts). Never prefix `SUPABASE_SERVICE_ROLE_KEY`, `SESSION_SECRET`, or AI keys with `NEXT_PUBLIC_`.

| Variable | Required | Default | Description |
|---|---|---|---|
| `SUPABASE_URL` | **Yes** | — | Your Supabase Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | **Yes** | — | Server-only Supabase `service_role` key |
| `SESSION_SECRET` | **Yes** | — | Random secret (>= 32 chars) used to HMAC-sign `briefready_session` cookies |
| `LLM_PROVIDER` | No | `gemini` | Active AI provider: `gemini` or `groq` |
| `LLM_MODEL` | No | `gemini-3.5-flash-lite` / `openai/gpt-oss-120b` | Optional model override for the selected provider |
| `LLM_API_KEY` | Conditional | — | API key for `LLM_PROVIDER` (required if provider-specific key is not set) |
| `GEMINI_API_KEY` | Conditional | — | Google Gemini API key (used when `LLM_PROVIDER=gemini`) |
| `GROQ_API_KEY` | Conditional | — | Groq API key (used when `LLM_PROVIDER=groq`, or as automatic fallback for Gemini) |
| `REGISTRATION_CODE` | No | — | Optional invite code required for new builder registrations |
| `APP_BASE_URL` | No | Request origin | Canonical production URL (e.g., `https://your-app.vercel.app`) for OAuth & origin checks |

Example `.env.local`:

```env
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
LLM_PROVIDER=gemini
LLM_MODEL=
LLM_API_KEY=
GEMINI_API_KEY=your-gemini-api-key
GROQ_API_KEY=your-groq-api-key
SESSION_SECRET=replace-with-a-random-string-of-at-least-32-characters
REGISTRATION_CODE=
APP_BASE_URL=http://localhost:3000
```

---

## Usage & API Reference

### Available Scripts

```bash
npm run dev     # Start Next.js development server
npm run build   # Build production bundle
npm run start   # Start production server
npm run lint    # Run ESLint (next lint)
npm test        # Run all 5 unit/pipeline test suites (21 tests)
```

### API Reference

#### Authentication & Settings
| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/auth/register` | Register a new builder account (supports optional `REGISTRATION_CODE`) |
| `POST` | `/api/auth/login` | Sign in with email & password, issues signed `httpOnly` cookie |
| `POST` | `/api/auth/logout` | Revoke current builder session |
| `POST` | `/api/auth/logout-all` | Revoke all active sessions for the authenticated builder |
| `GET` | `/api/auth/me` | Return current authenticated builder profile |
| `GET` | `/api/auth/google` & `/callback` | Initiate and complete Google OAuth PKCE flow via Supabase |
| `PATCH` | `/api/settings/profile` | Update builder display name/profile |
| `PATCH` | `/api/settings/password` | Update builder password |

#### Builder Workspace, AI & Projects
| Method | Endpoint | Description |
|---|---|---|
| `GET`, `POST` | `/api/clients` | List or create clients |
| `GET`, `PATCH`, `DELETE` | `/api/clients/[id]` | Read, update, or archive a client |
| `GET`, `POST` | `/api/projects` | List projects or create a new project with locked original request |
| `GET`, `PATCH`, `DELETE` | `/api/projects/[id]` | Read, update, or archive a project |
| `POST` | `/api/projects/[id]/analyse` | Run AI requirement extraction & quote verification |
| `GET`, `POST` | `/api/projects/[id]/requirements` | List or manually add requirements |
| `PATCH`, `DELETE` | `/api/requirements/[id]` | Edit or remove a requirement |
| `GET`, `POST` | `/api/questions` | List or create clarification questions |
| `POST` | `/api/questions/generate` | Draft a plain-language clarification question with AI |
| `PATCH`, `DELETE` | `/api/questions/[id]` | Edit or delete a draft question |
| `GET`, `POST` | `/api/projects/[id]/portal-link` | Check or rotate the project's client portal link |
| `POST` | `/api/projects/[id]/rounds/[rid]/send` | Send a clarification round to the client portal |
| `POST` | `/api/projects/[id]/reconcile` | Reconcile client responses into AI change proposals |
| `PATCH` | `/api/proposals/[id]` | Accept, edit, or reject an individual change proposal |
| `POST` | `/api/projects/[id]/proposals/accept-remaining` | Bulk-accept remaining pending proposals |
| `POST` | `/api/projects/[id]/apply` | Apply accepted proposals with pre/post snapshots |
| `POST` | `/api/projects/[id]/finalise-wording` | Format brief wording with AI |
| `GET`, `PATCH` | `/api/projects/[id]/final/[vid]` | Read or edit a final brief draft version |
| `POST` | `/api/projects/[id]/final/[vid]/approve` | Record builder approval for a brief version |
| `POST` | `/api/projects/[id]/final/[vid]/share` | Share a brief version to the client portal |
| `POST` | `/api/projects/[id]/final/[vid]/reopen` | Reopen a Final brief into a new draft version |
| `GET` | `/api/projects/[id]/final/export` | Export Final brief (`?format=markdown` or print-ready HTML) |
| `GET` | `/api/search` | Search across builder projects and clients |
| `POST` | `/api/notifications/seen` | Mark builder notifications as seen |

#### Public Client Portal (Token-Gated)
| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/public/links/[token]/submit` | Submit client answers to open clarification questions |
| `POST` | `/api/public/briefs/[token]/approve` | Record client approval (triggers `finalise_version()` if builder approved) |
| `POST` | `/api/public/briefs/[token]/request-changes` | Submit client change request feedback on a shared draft |
| `POST` | `/api/public/briefs/[token]/reject` | Reject a shared brief draft |

---

## Testing

Run the test suite with:

```bash
npm test
```

This executes Node's native test runner across five verification suites:
- `lib/highlight/findRanges.test.ts` — Verbatim quote matching, normalization, overlapping ranges, and byte-identical concatenation
- `lib/ai/analyse.test.ts` — Quote downgrade to `Missing` and retry/validation failure safety
- `lib/ai/reconcile.test.ts` — Proposal normalization, semantic validation, and upstream `429`/`503` propagation
- `lib/ai/finaliseWording.test.ts` — Scope placement and invented-number checks
- `lib/workspace/briefLogic.test.ts` — Unresolved requirement ordering and workspace navigation

---

## Contributing

Contributions are welcome! To contribute:

1. Fork the repository and create a feature branch (`git checkout -b feat/your-feature`).
2. Install dependencies and verify the existing tests pass (`npm test`) and lint is clean (`npm run lint`).
3. Keep changes scoped, preserve server-only security boundaries, and add unit tests for new logic.
4. Open a Pull Request describing the problem, your solution, and how it was tested.

---

## License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.

---

## Credits

- **Login page hero video:** ["Typing on a laptop"](https://mixkit.co/free-stock-video/typing-on-a-laptop-242/) via Mixkit — [Mixkit Stock Video Free License](https://mixkit.co/license/) (free for commercial and non-commercial use without attribution).
