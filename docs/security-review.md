# Security review — Tender Management App

**Step 8.4 · 21 October 2026**
**Covers:** the app code, the database access rules, file storage, the libraries the app depends on, and the settings in Supabase, Vercel and Gmail.

---

## 1. Summary

| Area | Result |
|---|---|
| Database access rules (Row Level Security) | ✅ On for every table. Every rule now requires an **active** account. |
| Functions with elevated rights | ✅ Signed-out visitors can't call them. Role checks always answer yes or no. |
| Sign-in and sessions | ✅ Invite-only. A password change signs out other devices. Deactivating someone blocks their login. |
| Redirects after sign-in | ✅ They can only go to pages inside the app. |
| Browser security headers | ✅ Added to every page. |
| File storage | ✅ The bucket is private. Files are reached only through 60-second links, after a permission check. |
| Secrets | ✅ The secret key is used only on the server, and only after an admin check. |
| Libraries the app depends on | ✅ `npm audit --omit=dev` reports **0 vulnerabilities**. |
| Audit log | ✅ It can't be changed through the API. Entries are kept for 2 years. |
| Repeatable database check | ✅ `supabase/checks/security_check.sql` gives **8 × OK**. |

**Six issues were found and fixed.** None of them was open to people outside the team. The most serious one (issue 1 below) could only be used by someone who knew a person's internal ID.

---

## 2. Issues found and fixed

| # | Issue | Risk | Fix | Step |
|---|---|---|---|---|
| 1 | The role checks answered "unknown" rather than "no" when nobody was signed in. Because of that, two GDPR functions (export, anonymise) could be called without signing in, by someone who knew a person's internal ID. | High | The checks now always answer yes or no. Signed-out visitors can no longer call any of the app's action functions. | 8.2 — `0003_null_safe_checks.sql` (and `0002` re-run) |
| 2 | A deactivated person kept their Supabase login. Outside the app, using the API directly, they could still read, mark and delete their old notifications and their saved filters. | Medium | Every "your own records" rule now also requires an active account. Deactivating someone also blocks their login in Supabase Auth, and reactivating unblocks it. | 8.4 — `0006_active_accounts_only.sql` and `admin/users/actions.ts` |
| 3 | The `?next=` link on the sign-in page could send people to another website after they signed in (an "open redirect"). | Medium | Only paths inside the app are accepted. | 7.1 — `lib/safe-next.ts` |
| 4 | There were no browser security headers. | Medium | A Content-Security-Policy and related headers are added to every page (section 5). | 8.4 — `proxy.ts` and `lib/security-headers.ts` |
| 5 | Changing or resetting a password left other devices signed in. | Low | All other sessions are signed out. | 8.4 — `profile/actions.ts` and `set-password/actions.ts` |
| 6 | A developer-only tool (`shadcn`) was listed as a production library. | Low | It is now a development library, so it isn't installed on Vercel. | 8.4 — `package.json` |

---

## 3. How the app is protected, layer by layer

1. **Proxy (`proxy.ts`).** It runs on every request. It keeps the sign-in fresh, sends signed-out visitors to the sign-in page, and adds the security headers.
2. **Pages and actions.** `requireProfile()` and `requireRole()` turn away deactivated people and wrong roles. Everything the browser sends is checked with Zod before it is used.
3. **Database (Row Level Security).** Postgres itself refuses anything a person's role doesn't allow, even if someone bypasses the app and calls the API directly. This is the lock that counts.
4. **Storage.** The `tender-documents` bucket is private. Uploads are allowed only when the person can edit that tender. Downloads go through `/api/documents/…`, which checks access first and then redirects to a link that works for 60 seconds.
5. **Secrets.** `SUPABASE_SECRET_KEY`, `SMTP_PASS` and `CRON_SECRET` exist only on the server, in `.env.local` locally and in Vercel environment variables in production. None of them starts with `NEXT_PUBLIC_`, so none is ever sent to a browser.
6. **Audit log.** Sign-ins, user changes, exports and retention actions are recorded. The log can't be edited through the API.

---

## 4. Database access rules: who can do what

**Roles:** Admin · Manager · Member · Viewer.

**Who can edit a tender:** a Manager or Admin, or a Member who owns the tender or is on its team.

| Data | Read | Create / change | Delete |
|---|---|---|---|
| Tenders | All active users | Members+ create; anyone who can edit the tender changes it | Admins |
| Tasks | All active users | Anyone who can edit the tender; the assignee updates their own task | Anyone who can edit the tender |
| Documents | All active users | Anyone who can edit the tender | Managers, Admins |
| Document versions and files | All active users | Upload: anyone who can edit the tender | Admins |
| Comments | All active users | Members+ write; authors edit their own | The author, or an Admin |
| Tender team and tender tags | All active users | Anyone who can edit the tender | Anyone who can edit the tender |
| Tag list | All active users | Managers, Admins | Managers, Admins |
| Profiles | All active users | Your own name and photo (not your role); Admins change everything | Admins |
| Notifications and saved filters | Your own only | Your own | Your own |
| App settings | All active users | Admins | Admins |
| Status history and activity feed | All active users | Written only by the database | — |
| Audit log | Admins | Written only by the server and a database trigger | Only the daily job, after 2 years |

**Design decisions to confirm with the client:**
- Viewers can **read** every tender. The app is for a small internal team.
- Deactivated people can't read or change anything, from the moment they are deactivated.

---

## 5. Security headers (every page)

| Header | What it does |
|---|---|
| Content-Security-Policy | Scripts, styles, fonts and images load only from the app itself. Data can be sent only to the app and **your** Supabase project. Other sites can't show the app in a frame. Plugins are off. Forms can't post anywhere else. |
| Strict-Transport-Security | Browsers use HTTPS only, for 2 years (production only). |
| X-Frame-Options: DENY | Stops framing in older browsers ("clickjacking"). |
| X-Content-Type-Options: nosniff | Browsers won't guess file types. |
| Referrer-Policy: same-origin | Links to tenders aren't passed on to other websites. |
| Permissions-Policy | Camera, microphone, location, payment and USB are switched off. |
| Cross-Origin-Opener-Policy | Other tabs can't reach this one. |

PDF, Excel and JSON downloads (`/api/…`) don't get the page CSP, because the browser's PDF viewer can refuse files that carry one. They keep `nosniff` and `no-store`.

---

## 6. Libraries the app depends on

- `npm audit --omit=dev` → **0 vulnerabilities**. This covers the libraries that run on Vercel.
- The development tools (TypeScript, Tailwind, the shadcn command-line tool) are used only when building, never when the app is running.
- ⚠️ **Never run `npm audit fix --force`.** It can install breaking major versions. Update one library at a time, then test.
- Re-run `npm audit --omit=dev` every month, and before each handover.

---

## 7. Repeatable database check

Run **`supabase/checks/security_check.sql`** in Supabase → SQL Editor. It is read-only and changes nothing.

**Expected result: 8 rows, all `OK`.** Run it after every database change.

| # | Check |
|---|---|
| 1 | Row Level Security is on for every table |
| 2 | No rule is open to signed-out visitors |
| 3 | Signed-out visitors can't call functions that have elevated rights |
| 4 | No views bypass the access rules |
| 5 | Storage buckets are private |
| 6 | The audit log can't be edited through the API |
| 7 | Role checks are NULL-safe (`0003` is installed) |
| 8 | Deactivated people can't reach any data (`0006` is installed) |

---

## 8. Settings checklist (confirm in each dashboard)

### Supabase → Authentication
- [ ] **Sign In / Providers → "Allow new users to sign up": OFF.** The app is invite-only.
- [ ] **Email provider → "Confirm email": ON. "Secure email change": ON.**
- [ ] **Password requirements:** minimum length **8**, to match the app's forms, and require letters and digits.
- [ ] **Leaked password protection: ON.** This is available on the Pro plan and above.
- [ ] **URL Configuration:**
  - Site URL = the production address.
  - Redirect URLs = only the exact addresses you use: production `…/auth/confirm` and `http://localhost:3000/**` for development.
  - No wide wildcards such as `https://*.vercel.app/**`.
- [ ] **Sessions:** JWT expiry stays at the default of **3600 seconds**, not longer.
- [ ] **SMTP Settings:** the custom Gmail SMTP is in use, with the company sender address.

### Supabase → Database, API and Storage
- [ ] **Data API → Exposed schemas:** `public` (and `graphql_public`) only.
- [ ] **Database → Settings → SSL: "Enforce SSL on incoming connections": ON.**
- [ ] **Advisors → Security Advisor:** no errors.
- [ ] **Storage:** the `tender-documents` bucket is **not** public (check 5 above confirms this).
- [ ] The database password is strong and kept in a password manager.

### Backups (important)
- **Free plan: no automatic backups.** Supabase recommends that Free projects export their data regularly.
- **Pro plan: daily backups, kept for 7 days.**
- Database backups **do not include Storage files**: uploaded documents need their own copy.
- [ ] **Decide one of these:**
  - (a) Move to Pro. Recommended for a business app.
  - (b) Run a weekly `supabase db dump`, keep it off-site, and also copy the `tender-documents` files.

### Vercel
- [ ] Environment variables: `SUPABASE_SECRET_KEY`, `SMTP_PASS` and `CRON_SECRET` are marked **Sensitive**. None starts with `NEXT_PUBLIC_`.
- [ ] Only `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL` and `NEXT_PUBLIC_APP_TIMEZONE` are public. That is safe: the publishable key can only do what the access rules allow.
- [ ] **Deployment Protection** is currently **off**, because Vercel Authentication also blocked the `*.vercel.app` production address for invited users. Once the app has its own domain, turn on **Standard Protection**: preview deployments are then protected and the production domain stays open. (Previews use the same database as production.)

### Accounts and code
- [ ] **2-Step Verification** is on for the Supabase, Vercel, GitHub and Google (Gmail) accounts.
- [ ] The GitHub repository is **private**, and `.env.local` was never committed.
- [ ] **Gmail:** SMTP uses an **app password**, not the account password. At handover, revoke it and create a new one, then update it in Supabase SMTP Settings and in Vercel `SMTP_PASS`.
- [ ] At handover, rotate `SUPABASE_SECRET_KEY` (Supabase → Settings → API Keys) and `CRON_SECRET`, then update Vercel and redeploy.

### Privacy paperwork (Step 8.5)
- [ ] Fill in the company details in `lib/privacy.ts` (name, address, privacy contact). The notice at `/privacy` shows any `[bracketed]` field as it is.
- [ ] Have the client's legal adviser or data protection officer check the wording of `/privacy`.
- [ ] Accept the **Supabase DPA** (Organization → Legal Documents) and note **Vercel's DPA** (part of Vercel's terms).
- [ ] **Email:** a personal `@gmail.com` account comes with no data processing agreement. For the client's live system, send from a **Google Workspace** account (and accept Google's Cloud Data Processing Addendum), or switch to a transactional email service (e.g. Resend) on the company domain.

---

## 9. Known limits (accepted)

| Limit | Why it's acceptable |
|---|---|
| The CSP allows inline scripts (`'unsafe-inline'`). | Next.js needs this unless every page is rendered per request with a "nonce". Scripts from other sites are still blocked, data can't leave for other servers, and React escapes all text. |
| After a sign-out elsewhere, a password change or a deactivation, an already-issued access token works for up to 1 hour. | The database refuses deactivated people immediately. Signed-out devices can't renew their session. |
| Uploaded files aren't virus-scanned. | Only team members upload and download them. Keep antivirus on office PCs. |
| There is no two-factor sign-in inside the app. | Possible later improvement (Supabase supports authenticator apps). |
| Repeated wrong-password attempts are limited by Supabase Auth's rate limits. | The defaults are reasonable, and failed sign-ins appear in the audit log. |
