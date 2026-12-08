# BriefReady

AI-powered workflow that turns vague client requests into an evidence-backed project brief approved by both builder and client.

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
