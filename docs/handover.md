# Handover: Tender Manager

**This document covers:**

- what the client receives;
- how the accounts move to the client;
- which keys to change afterwards;
- the acceptance test;
- the first week after go-live.

Work through it **from top to bottom**: the order matters.

| | |
|---|---|
| Client | [Company name] |
| Developer | [Your name], [email] |
| Handover date | [date] |
| Live address | [https://tenders.company.com] |

---

## 1. What the client receives

| Item | Where |
|---|---|
| The source code (Next.js 16, TypeScript) | GitHub repository, moved to the client (section 3.2) |
| The database: 6 migrations plus a read-only security check | `supabase/migrations/`, `supabase/checks/` |
| The live app with its database and files | Vercel project + Supabase project, moved to the client |
| Setup and deploy instructions | `README.md` |
| Admin guide | `docs/admin-guide.md` |
| User guide, with screenshots | `docs/user-guide.md` |
| Security review and settings checklist | `docs/security-review.md` |
| Responsive QA report | `docs/responsive-qa.md` |
| Document backup script | `scripts/backup-documents.mjs` |
| Walkthrough video (about 10 minutes) | [link], recorded from `docs/walkthrough-script.md` |

---

## 2. Before handover (developer)

- [ ] The latest code is on the main branch and the live site runs it.
- [ ] `npm run build` passes, and `npm audit --omit=dev` shows **0 vulnerabilities**.
- [ ] `supabase/checks/security_check.sql` shows **8 × OK** on the live database.
- [ ] The company details are filled in `lib/privacy.ts`; `/privacy` shows no `[brackets]`.
- [ ] Test data is removed from the live database:
    - sample tenders (if `seed_sample_data()` was used) and test documents;
    - test accounts: deactivate them, or anonymise them.
- [ ] Every item in section 8 of `docs/security-review.md` has been checked.

---

## 3. Moving the accounts to the client

### 3.1 The client creates (or chooses) these accounts first

| Service | What the client needs | Why |
|---|---|---|
| **GitHub** | An organisation or account | Owns the code |
| **Vercel** | A **Pro** team, with a payment method | The Hobby plan is for personal, non-commercial use only. A company app belongs on Pro (from $20 per developer seat per month; viewer seats are free). |
| **Supabase** | An organisation, **Pro recommended** | Pro adds daily backups, and the project isn't paused after a week without activity |
| **Email** | A company mailbox for sending, e.g. a Google Workspace account with an App Password, or a service like Resend on the company domain | A personal Gmail account has no data processing agreement |
| **Domain** | A subdomain, e.g. `tenders.company.com` | A stable address that the company owns |

The client then adds the developer as a **member** of the new Vercel team and the new Supabase organisation. The move needs this, and the client can remove the developer later (section 6).

### 3.2 GitHub: move the repository

1. Go to the repository → **Settings → General → Danger Zone → Transfer ownership** and choose the client's organisation.
2. Keep it **private**.

### 3.3 Vercel: move the project

1. Go to the project → **Settings → General → Transfer Project** and choose the client's team.
2. **Moved automatically:** deployments, environment variables, domains, the daily cron job and the function region (Frankfurt). The move takes 10 seconds to 10 minutes, with **no downtime**.
3. **Then check:**
    - **Settings → Git** is still connected to the repository at its new GitHub location. If not, reconnect it; the client's GitHub organisation must allow the Vercel app.
    - **Settings → Environment Variables:** all of them are there.
    - **Settings → Functions:** the region is Frankfurt (`fra1`).
    - **Settings → Cron Jobs:** `/api/cron/reminders` is listed.

### 3.4 Supabase: move the project

1. Go to **Project Settings → General → Transfer project** and choose the client's organisation.
2. **Requirements:**
    - The developer is the **owner** of the current organisation and a member of the client's.
    - The project has no GitHub integration and no log drains.
3. The project keeps its address, keys, data and files, so the app keeps working. Moving from a paid plan to Free can mean 1 to 2 minutes of downtime.

### 3.5 Email: send from the company's mailbox

1. **Supabase → Authentication → Emails → SMTP Settings:** enter the new mailbox's host, port, user, password and sender. This is used for invitations and password resets.
2. **Vercel → Environment Variables:** update `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` and `SMTP_FROM`. This is used for reminders and @mention emails.
3. Redeploy: Vercel → Deployments → latest → **Redeploy**.
4. Test: use **Forgot your password?** on the sign-in page, and @mention a colleague in a comment.

### 3.6 Domain

1. **Vercel → Settings → Domains → Add** the client's subdomain. Set the DNS record Vercel shows (usually a CNAME).
2. Update the address in three places:
    - Supabase → Authentication → URL Configuration: **Site URL**;
    - Supabase → Authentication → URL Configuration: **Redirect URLs** (`https://tenders.company.com/**`);
    - Vercel: **`NEXT_PUBLIC_SITE_URL`**, followed by a redeploy.
3. **Vercel → Settings → Deployment Protection → Standard Protection: ON.** Previews become private and the live domain stays open.

---

## 4. Change the keys (after the move)

Everyone who worked on the project before handover has seen these keys, so replace them:

| Key | Where to create the new one | Where to put it |
|---|---|---|
| `SUPABASE_SECRET_KEY` | Supabase → Project Settings → API Keys → create a new **secret key**, then delete the old one | Vercel env, the client's `.env.local` |
| Database password | Supabase → Database → Settings → Reset password | The client's password manager (only needed for backups / CLI) |
| `CRON_SECRET` | Any new long random string (`openssl rand -hex 32`) | Vercel env |
| `SMTP_PASS` | New in 3.5 already | Done |

Then **redeploy** in Vercel and run the acceptance test (section 5).

---

## 5. Acceptance test (client, about 30 minutes)

Use two browsers: one signed in as an **Admin**, one as a **Member**.

| # | Do this | Expected |
|---|---|---|
| 1 | Open the live address, then `/privacy` | The sign-in page; the privacy notice shows the company's details |
| 2 | Admin: **Users → Invite person** (a Member) | An invitation email from the company mailbox; **Accept invitation** → choose a password → signed in |
| 3 | Member: **New tender** with a deadline in 2 days | Shows on the Tenders list with a **red** deadline |
| 4 | Member: **Change status** to *Submitted* without a proposal document | Refused, with a clear message |
| 5 | Upload a document (Proposal), then **Upload a new version** | Version history shows v1 and v2; both download |
| 6 | Change the status to *Submitted*, then to *Won* with a result date | Status history shows both changes, with notes |
| 7 | Add a task for the Admin, due tomorrow | The Admin's bell shows "New task assigned to you" |
| 8 | Comment and @mention the Admin | Bell notification and email, with a link to the comment |
| 9 | Admin: open `/api/cron/reminders?dry=1` | A preview listing the reminders; nothing is sent |
| 10 | Tenders → **Export** → PDF list, then Excel workbook | Both open and match the screen |
| 11 | Dashboard → **Print** → Save as PDF | A clean A4 landscape page |
| 12 | Member: **Profile → Download my data** | A JSON file with that person's data |
| 13 | Admin: **Deactivate** the Member | The Member's next click goes to sign-in; signing in fails |
| 14 | Admin: **Audit log** | Entries for the invitation, sign-ins, exports, data download and deactivation |
| 15 | Run the app on a phone | Bottom menu, nothing cut off, tick a task |
| 16 | Supabase SQL Editor: `security_check.sql` | 8 × OK |

**Accepted by** (client): ________________________ Date: ____________

---

## 6. After go-live

**Client admin, first week:**

- [ ] Invite the team and give everyone the right role (Admin guide, section 2).
- [ ] **Settings → Data retention:** set the years agreed with management.
- [ ] Set up the **weekly document backup** and decide how the database is backed up: Supabase Pro, or an export (Admin guide, section 10).
- [ ] Share `docs/user-guide.md` (or the video) with the team.

**Developer access after the support period:**

- [ ] Client removes the developer from the Vercel team, the Supabase organisation and the GitHub repository.
- [ ] The developer's admin account in the app is deactivated.
- [ ] Keys changed once more if the developer still had them (section 4).

---

## 7. Support

| | |
|---|---|
| Included support | [e.g. 30 days of bug fixes after acceptance] |
| How to report a problem | [email / Upwork message]. Please include the page address, what you did, what you expected and a screenshot. |
| Response time | [e.g. within 2 working days] |
| Changes and new features | Quoted separately |
