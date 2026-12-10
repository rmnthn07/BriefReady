# BriefReady

BriefReady helps software builders and agencies turn messy, vague client messages into a clear project brief that both the builder and the client approve before work starts.

**Live App:** [https://brief-ready-x-man.vercel.app/](https://brief-ready-x-man.vercel.app/)

---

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

## Running Locally

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and fill in your Supabase and AI keys.
3. Run the database migrations in `supabase/migrations/` in alphabetical order.
4. Start the app and run tests:
   ```bash
   npm run dev
   npm test
   ```

---

## Deployment

BriefReady is a single Next.js App Router deployment (frontend + server route handlers + middleware) backed by Supabase PostgreSQL. All database and LLM calls run exclusively on the server.

### 1. Environment Variables

Set these in **Vercel → Project Settings → Environment Variables** (never prefix any of them with `NEXT_PUBLIC_`):

| Name | Purpose | Server-only | Where to obtain it |
| --- | --- | --- | --- |
| `SUPABASE_URL` | Supabase project REST/Auth endpoint | Yes | Supabase Dashboard → Project Settings → API → Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Admin key used by server routes (bypasses RLS) | Yes | Supabase Dashboard → Project Settings → API → `service_role` secret |
| `LLM_PROVIDER` | Primary AI provider (`gemini` or `groq`, default `gemini`) | Yes | Set to `gemini` or `groq` |
| `LLM_MODEL` | Optional model override (defaults to `gemini-2.5-flash` / `openai/gpt-oss-120b`) | Yes | Provider model catalog |
| `LLM_API_KEY` | Primary API key for the selected `LLM_PROVIDER` | Yes | Google AI Studio (for `gemini`) or Groq Console (for `groq`) |
| `GEMINI_API_KEY` | Optional Gemini key (fallback if `LLM_API_KEY` is not set) | Yes | Google AI Studio → API Keys |
| `GROQ_API_KEY` | Optional Groq fallback key when `LLM_PROVIDER=gemini` | Yes | Groq Console → API Keys |
| `SESSION_SECRET` | HMAC-SHA256 secret for signing session cookies (min 32 random chars) | Yes | Generate locally: `openssl rand -base64 32` |
| `REGISTRATION_CODE` | Optional invite code required on `/api/auth/register` | Yes | Choose a strong random string to restrict signups |
| `APP_BASE_URL` | Canonical production origin (used for OAuth & origin checks) | Yes | Your Vercel production URL (e.g. `https://briefready.vercel.app`) |

### 2. Supabase Migration Steps

1. Create a Supabase project at [supabase.com](https://supabase.com).
2. Run every migration in `supabase/migrations/` in alphabetical order, either via the Supabase CLI:
   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push
   ```
   Or by running each file in `supabase/migrations/` in order in **Supabase Dashboard → SQL Editor**:
   - `001_init.sql`
   - `002_grant_service_role.sql`
   - `002_portal_rounds_drafts.sql`
   - `003_dashboard_confirmed_count.sql`
   - `004_builder_notifications_seen.sql`
   - `005_builder_questions.sql`
   - `005_final_briefs_shared.sql`
   - `006_requirements_updated_at.sql`
   - `007_save_project_analysis.sql`
   - `008_reconcile_and_apply.sql`
   - `009_save_project_analysis.sql`
   - `010_rotate_portal_link.sql`
   - `011_rate_limits.sql`
3. If using Google OAuth, configure the **Google** provider in **Supabase Dashboard → Authentication → Providers** and add `<APP_BASE_URL>/api/auth/google/callback` to **Authentication → URL Configuration → Redirect URLs**.

### 3. Vercel Deployment Steps

1. Push this repository to GitHub/GitLab/Bitbucket (verify `.env.local` is not tracked).
2. In Vercel, click **Add New → Project** and import the repository.
3. Keep the default **Next.js** framework preset (`npm run build` / `.next`).
4. Add all required environment variables from Section 1 for **Production** (and **Preview** if used).
5. Deploy. Vercel automatically provisions HTTPS and Node.js serverless functions (`maxDuration = 60` on AI routes).

### 4. Post-Deploy Security Checklist

- [ ] Confirm `GET /api/projects` without a session cookie returns `401`.
- [ ] Confirm visiting `/` while signed out redirects to `/login`.
- [ ] Confirm `briefready_session` cookie has `HttpOnly`, `Secure`, and `SameSite=Lax` flags in browser DevTools.
- [ ] Confirm response headers include `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Content-Security-Policy`, and `X-Robots-Tag: noindex, nofollow`, and no `X-Powered-By` header.
- [ ] Confirm Supabase `anon` key cannot read any table (`401` / `42501`) via `GET <SUPABASE_URL>/rest/v1/projects?select=*`.
- [ ] Confirm `POST /api/auth/login` rate-limits repeated failed attempts (`429`).
- [ ] Confirm `/c/<token>` client portal renders only public DTOs (no requirement IDs, classifications, or builder notes) and returns `X-Robots-Tag: noindex, nofollow`.

## Credits

- **Login page hero video**: ["Typing on a laptop"](https://mixkit.co/free-stock-video/typing-on-a-laptop-242/) via Mixkit — [Mixkit Stock Video Free License](https://mixkit.co/license/) (free for commercial and non-commercial use without attribution).
