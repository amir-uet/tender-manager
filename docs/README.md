# Tender Manager

An internal web app for a team that **bids on tenders**. It replaces spreadsheets, email threads and shared folders with one place for each tender, from first notice to Won or Lost. Each tender holds its status, deadlines, tasks, documents (with versions), comments and full history.

**Main features**

- **Tenders:** a list with search, filters and saved filters; a detail page with tabs; status changes that follow the business rules.
- **Tasks and reminders:** a My tasks page, plus daily reminder emails and in-app notifications.
- **Documents:** version history, restore and secure downloads.
- **Comments:** @mentions, and an activity history kept automatically by the database.
- **Dashboard:** KPIs and charts, and it prints well.
- **Exports:** Excel (list, tasks, a full tender pack) and PDF (tender summary, list).
- **Admin:** users and roles, invitations, settings, data retention and an audit log.
- **GDPR:** data download, anonymisation, retention rule and a privacy notice.
- Works on phones, tablets and desktops.

---

## Contents

1. [Tech stack](#1-tech-stack)
2. [Run it on your computer](#2-run-it-on-your-computer)
3. [Environment variables](#3-environment-variables)
4. [Set up Supabase](#4-set-up-supabase-once-per-project)
5. [Deploy to Vercel](#5-deploy-to-vercel)
6. [The daily job](#6-the-daily-job)
7. [Making changes later](#7-making-changes-later)
8. [Project structure](#8-project-structure)
9. [Security and privacy](#9-security-and-privacy)
10. [Troubleshooting](#10-troubleshooting)

---

## 1. Tech stack

| Part | Choice |
|---|---|
| Framework | **Next.js 16** (App Router, Server Actions), React 19, TypeScript |
| Styling | Tailwind CSS v4 (through the `@tailwindcss/turbopack` loader in `next.config.ts`; there is no `postcss.config`), shadcn/ui v4 on Base UI |
| Database, sign-in, files | **Supabase**: Postgres with Row Level Security, Auth, private Storage. Region: EU, Frankfurt |
| Hosting | **Vercel**, with functions in Frankfurt (`fra1`) and a daily Vercel Cron job |
| Email | Nodemailer over SMTP (Gmail App Password) |
| Exports | `write-excel-file` (Excel), `@react-pdf/renderer` (PDF, Public Sans fonts in `assets/fonts/`) |
| Validation | Zod v4 |

---

## 2. Run it on your computer

**You need:** Node.js **20.9 or newer** (22 LTS recommended), npm, and a Supabase project set up as in [section 4](#4-set-up-supabase-once-per-project).

```bash
git clone <your-repo-url> tender-manager
cd tender-manager
npm install
cp .env.example .env.local      # then fill in the values (section 3)
npm run dev                     # http://localhost:3000
```

Other commands:

| Command | What it does |
|---|---|
| `npm run build` | Production build (the same as Vercel runs) |
| `npm run start` | Runs that build locally |
| `npm audit --omit=dev` | Checks the libraries that run in production for known problems (should report 0) |

> ⚠️ Never run `npm audit fix --force`. It can install breaking major versions. Update one library at a time and test.

---

## 3. Environment variables

All of them are listed, with comments, in **`.env.example`**. Put them in `.env.local` on your computer and in **Vercel → Project → Settings → Environment Variables** for production.

| Name | Where to find it | Sent to the browser? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → Data API | Yes (safe) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase → Project Settings → API Keys (`sb_publishable_…`) | Yes (safe: it can only do what the access rules allow) |
| `SUPABASE_SECRET_KEY` | Supabase → Project Settings → API Keys (`sb_secret_…`) | **No, server only** |
| `NEXT_PUBLIC_SITE_URL` | Your live address, e.g. `https://tenders.yourcompany.com` (locally `http://localhost:3000`) | Yes |
| `NEXT_PUBLIC_APP_TIMEZONE` | The company time zone, e.g. `Europe/Berlin` | Yes |
| `SMTP_HOST`, `SMTP_PORT` | `smtp.gmail.com`, `465` | **No** |
| `SMTP_USER`, `SMTP_PASS` | The Gmail address and its 16-character **App Password** | **No** |
| `SMTP_FROM` | Optional sender, e.g. `Tender Manager <you@gmail.com>` | **No** |
| `CRON_SECRET` | Any long random string (`openssl rand -hex 32`) | **No** |

**Rules:**

- Never put `NEXT_PUBLIC_` in front of `SUPABASE_SECRET_KEY`, `SMTP_PASS` or `CRON_SECRET`.
- `.env.local` must never be committed.
- In Vercel, mark the three secrets as **Sensitive**.

---

## 4. Set up Supabase (once per project)

### 4.1 Create the project
Create a new project in region **Central EU (Frankfurt)**. Keep the database password in a password manager.

### 4.2 Create the database
Open **SQL Editor** and run each file in `supabase/migrations/` **in this order**, one at a time: paste it, then click Run.

| File | What it adds |
|---|---|
| `0001_initial_schema.sql` | All tables, access rules, triggers, the private `tender-documents` bucket (25 MB per file) and the sample-data function. **Run once, on an empty project.** |
| `0002_gdpr.sql` | Download-my-data and anonymise functions |
| `0003_null_safe_checks.sql` | Security fix: role checks always answer yes or no; signed-out visitors can't call action functions |
| `0004_retention.sql` | The retention rule (archive closed tenders after N years) |
| `0005_audit_log.sql` | The audit log table and its trigger |
| `0006_active_accounts_only.sql` | Security fix: deactivated people can't reach any data |

Files `0002`–`0006` are safe to run again. Then run the read-only check **`supabase/checks/security_check.sql`**. It must show **8 rows, all `OK`**.

> Tested: running these files in order on an empty database gives exactly the same database as the working app.

If `0001` shows *"Storage policies skipped (no privilege)"*, add the three policies from section 14 of that file under **Storage → Policies**.

### 4.3 Sign-in settings (Authentication)

| Where | Setting |
|---|---|
| **Sign In / Providers** | "Allow new users to sign up": **OFF** (the app is invite-only). Email provider: ON, "Confirm email": ON. |
| **Sign In / Providers → Email** | Minimum password length **8**, with letters and digits. "Secure email change": ON. |
| **URL Configuration** | Site URL = your live address. Redirect URLs: `https://<your live address>/**` and `http://localhost:3000/**`. No wide wildcards. |
| **Emails → SMTP Settings** | Custom SMTP: host `smtp.gmail.com`, port `465`, your Gmail address, the App Password, and a sender name. |

### 4.4 Email templates (Authentication → Emails → Templates)
The links must go to the app's confirm page. That page has a button, so company mail scanners that open links can't use up the one-time code. In each template, use this link:

**Invite user**
```html
<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite&next=/set-password">Accept the invitation</a>
```

**Reset password**
```html
<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/set-password">Choose a new password</a>
```

### 4.5 The first admin
There is no sign-up page, so the first account is made in Supabase:

1. Go to **Authentication → Users → Add user → Create new user**.
2. Enter an email and a password, and tick **Auto Confirm User**.
3. The **first account automatically becomes Admin.** Everyone created after it starts as Viewer.

Sign in to the app with that account, then invite everyone else from **Admin → Users → Invite person**.

### 4.6 Sample data (optional, for demos)
In the SQL Editor, run `select public.seed_sample_data();`. It adds 6 tenders, 5 tasks and 3 tags, and only works while there are no tenders yet.

---

## 5. Deploy to Vercel

1. Push the code to a **private** GitHub repository.
2. In Vercel, go to **Add New → Project** and import the repository. Next.js is detected automatically. For a company app, use a **Pro** team: the Hobby plan is for personal, non-commercial use only.
3. **Environment Variables:** add everything from section 3, for Production (and Preview if you use it).
4. **Settings → Functions → Function Region:** choose **Frankfurt (fra1)**, so the server runs next to the database.
5. Deploy. Then make sure `NEXT_PUBLIC_SITE_URL` and the **Supabase Site URL** both match the live address, and redeploy if you changed one.
6. **Custom domain (recommended):** add it under Settings → Domains, then update the two addresses above. With a custom domain you can also turn on **Deployment Protection → Standard Protection**, which locks preview deployments while the live site stays open.

Every push to the main branch deploys automatically.

---

## 6. The daily job

`vercel.json` runs **`/api/cron/reminders`** every day at **05:00 UTC**. On the Hobby plan, Vercel may run it at any time within that hour. Vercel sends `CRON_SECRET` with the call, so nobody else can trigger it.

Each run does these things, in this order:

1. **Retention:** archives closed tenders older than the set number of years (Admin → Settings).
2. **Clean-up:** deletes audit-log entries older than 2 years and notifications older than 6 months.
3. **Reminders:** tender deadlines (7, 3 and 1 days before, and overdue) and tasks (1 day before and on the day). Each person gets **one** digest email, unless they turned emails off in Profile, plus in-app notifications. A reminder is never sent twice.

**Run it by hand** while signed in as an admin:

- `/api/cron/reminders?dry=1` shows a preview; nothing is sent or changed.
- `/api/cron/reminders` really runs it.

---

## 7. Making changes later

- **Code:** change, test with `npm run dev`, run `npm run build`, then push. Vercel deploys it.
- **Database:** never edit an old migration. Add a new numbered file, for example `supabase/migrations/0007_….sql`, run it in the SQL Editor, then run `security_check.sql` again (all `OK`).
- **Privacy notice:** the company details are in `lib/privacy.ts`. If you change the notice text in `app/privacy/page.tsx`, also update `lastUpdated`.
- **Libraries:** once a month, run `npm audit --omit=dev` and update single packages if needed.

---

## 8. Project structure

```
app/
  (auth)/             sign in, forgot password, set password, /auth/confirm
  (app)/              signed-in pages: dashboard, tenders, tasks, search,
                      activity, profile, admin/{users, settings, audit}
  api/                downloads (Excel/PDF/JSON), document links, daily job
  privacy/            public privacy notice
  auth/signout/       sign-out route
components/           UI by area: tenders, tasks, documents, comments,
                      dashboard, admin, layout, ui (shadcn)
lib/                  shared logic: supabase/ (server, browser, admin,
                      session), auth & roles, dates & time zone, exports
                      (excel.ts, pdf/), reminders, audit, retention,
                      privacy, security headers
assets/fonts/         Public Sans for the PDFs (licence: OFL.txt)
supabase/migrations/  database, run in order (section 4.2)
supabase/checks/      read-only security check
scripts/              backup-documents.mjs: copies every uploaded document
                      to a folder (see docs/admin-guide.md, section 10)
docs/                 user guide (+ images/), admin guide, handover checklist,
                      walkthrough video script, security review, responsive QA
proxy.ts              runs on every request: sign-in check + security headers
vercel.json           the daily job's schedule
```

---

## 9. Security and privacy

- **Access rules live in the database** (Row Level Security), so even direct API calls can't get round them. The app also checks roles on every page and action.
- **Roles:**
    - **Admin:** everything.
    - **Manager:** any tender.
    - **Member:** tenders they own or are on the team of.
    - **Viewer:** read-only.
- **Security headers and Content-Security-Policy** are set in `proxy.ts` (`lib/security-headers.ts`).
- **Audit log:** Admin → Audit log, kept for 2 years.
- **GDPR:**
    - Profile → Download my data.
    - Admin → Users → ⋯ → Download data / Anonymise.
    - The retention rule (Admin → Settings).
    - The public privacy notice at **`/privacy`**.
- Full details and a settings checklist (backups, keys, Gmail) are in **`docs/security-review.md`**.
- **Backups:** Supabase backups never include the uploaded documents. Back them up with `node --env-file=.env.local scripts/backup-documents.mjs`; **`docs/admin-guide.md`** explains this and the other admin tasks.

---

## 10. Troubleshooting

| What you see | What to do |
|---|---|
| A page says *"The database isn't updated yet: run …sql"* | Run the named migration in the Supabase SQL Editor. |
| Invitation or reset emails don't arrive | Check Authentication → Emails → SMTP Settings (App Password, port 465) and the spam folder. Gmail allows only a limited number of emails per day. |
| *"This link has expired or was already used"* | Admin → Users → **Resend** (invitations), or use **Forgot your password?** again. |
| The link in an email opens the wrong address | Fix the Supabase **Site URL** and `NEXT_PUBLIC_SITE_URL`. |
| Document upload fails | Check that the `tender-documents` bucket exists and has its 3 policies (section 4.2). The person must be allowed to edit that tender. |
| Reminders aren't sent | Check `CRON_SECRET` and the `SMTP_…` variables in Vercel. Open `/api/cron/reminders?dry=1` as an admin to see what would be sent. |
| Someone can't sign in after being deactivated | Expected. Reactivate them in Admin → Users. |
