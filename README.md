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

## Credits

- **Login page hero video**: ["Typing on a laptop"](https://mixkit.co/free-stock-video/typing-on-a-laptop-242/) via Mixkit — [Mixkit Stock Video Free License](https://mixkit.co/license/) (free for commercial and non-commercial use without attribution).
