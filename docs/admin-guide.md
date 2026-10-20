# Admin guide: Tender Manager

**For:** everyone with the **Admin** role.
**Covers:** people and roles, leavers, GDPR requests, data retention, the audit log, the daily job, backups and a security routine.
**Last updated:** 21 October 2026

---

## Contents

1. [Your admin pages](#1-your-admin-pages)
2. [Roles: who can do what](#2-roles-who-can-do-what)
3. [Inviting people](#3-inviting-people)
4. [Changing a role](#4-changing-a-role)
5. [When someone leaves](#5-when-someone-leaves)
6. [GDPR requests](#6-gdpr-requests)
7. [Data retention (Settings)](#7-data-retention-settings)
8. [The audit log](#8-the-audit-log)
9. [The daily job: reminders and housekeeping](#9-the-daily-job-reminders-and-housekeeping)
10. [Backups](#10-backups)
11. [Monthly security routine](#11-monthly-security-routine)
12. [Quick answers](#12-quick-answers)

---

## 1. Your admin pages

On a computer they are in the left sidebar under **Administration**. On a phone or tablet, use the account menu (your initials, top right) → **Settings**, where the **Audit log** button sits at the top.

| Page | What it's for |
|---|---|
| **Users** | Invite people, change roles, deactivate or reactivate, download someone's data, anonymise |
| **Settings** | Data retention: how long closed tenders stay in the lists |
| **Audit log** | Who signed in, changed accounts, downloaded data or archived tenders, and when |
| **Activity** | Every change to tenders, tasks, documents and comments (managers see this too) |

---

## 2. Roles: who can do what

| Role | Can |
|---|---|
| **Admin** | Everything, plus users, settings and the audit log |
| **Manager** | Create and edit **any** tender, choose owners, change status, delete documents |
| **Member** | Create tenders (as their owner) and work on tenders they **own or are on the team of**; comment on any tender |
| **Viewer** | Read everything and export, but change nothing |

**Who can edit a tender:** Admins, Managers, the tender's owner, and Members added to its team (tender page → **Team**).

**Good practice:**

- Give each person the **lowest role** that lets them do their job.
- Keep **at least two Admins**, so one can always help the other. You can't change or deactivate your own account.

---

## 3. Inviting people

1. Go to **Users → Invite person**.
2. Enter their **Work email**, **Full name** and **Role**, then click **Send invitation**.
3. They get an email with an **Accept invitation** button. They choose a password (at least 8 characters) and are in.

Until they accept, the person shows as **Invited**. If they can't find the email:

- Ask them to check their spam folder.
- Check the address for typing mistakes.
- Click **Resend invite** on their row. Old links stop working after a while, so a fresh one always helps.

---

## 4. Changing a role

Pick the new role in the **Role** drop-down on the person's row. It's saved straight away and works on their next click. The audit log records who changed it, from what, to what.

---

## 5. When someone leaves

Work through these steps in order.

1. **Hand over their work.**
    - **Tenders they own:** Tenders → **Filters → Owner** = that person. Open each one → **Edit** → choose a new **Owner**.
    - **Open tasks:** My tasks → **Everyone**. Give each of their tasks to someone else on the tender's **Tasks** tab.
    - **Tender teams:** remove them on the tender page under **Team** if you like. Once deactivated, they can't use it anyway.
2. **Deactivate** them: Users → **Deactivate** → confirm.
    - They're signed out and **their login is blocked** at once.
    - Their tenders, tasks, comments and history stay exactly as they are.
    - **Reactivate** brings everything back with one click.
3. **If they asked for a copy of their data**, do it now: the **⋯** menu on their row → **Download personal data** (a JSON file). Send it to them securely.
4. **Anonymise** only if they ask to be erased, or if your company's policy says so (see section 6). It's optional, and it **can't be undone**.

---

## 6. GDPR requests

You must reply **within one month**. Every data download and anonymisation is recorded in the audit log automatically.

| They ask to… | What to do |
|---|---|
| **See their data** / **take it with them** | They can do it themselves: **Profile → Download my data**. Or you do it: **Users → ⋯ → Download personal data**. Both give the same JSON file. |
| **Correct their name** | They change it in **Profile**, or you edit it for them. |
| **Correct their email address** | Ask your developer. It has to change in two places in Supabase (Authentication → Users, and the `profiles` table). |
| **Be erased** | Anonymise them; the steps are below. |
| **Stop or limit a use of their data** | Look at the request with your data protection contact. Deactivating them stops all further use straight away. |

### How to anonymise someone

1. **Deactivate** them first. Anonymise is only offered for deactivated people.
2. Download their data if they asked for it, and hand over their open tasks (section 5).
3. Click **⋯ → Anonymise…**, read the summary and type their **full name** exactly as shown, then click **Anonymise**.

| What changes | What stays |
|---|---|
| Their name and email become **"Former user"** everywhere, including in @mentions | Tenders, tasks, documents, comments and history: the company's records |
| Their notifications, saved filters and reminder history are deleted | Their name written as plain text (without @) in comments or descriptions. Edit those by hand if needed. |
| Their login is blocked for good | |

Anonymised people disappear from the Users list.

---

## 7. Data retention (Settings)

**Settings → Data retention** decides how long **closed** tenders (Won, Lost, Cancelled, No bid) stay in everyday use.

- **Archive closed tenders after _N_ years:** type a number and click **Save**. `0` switches automatic archiving off; the maximum is 50.
- **Due to be archived:** the tenders the rule will archive at the next daily run. **Archive these now** does it straight away.
- **Archived tenders:** the newest 100. **Restore** brings one back, and a restored tender is never archived automatically again.

**Archived ≠ deleted.**

- Archived tenders are hidden from the lists, dashboard, search and exports.
- Everything is kept: tasks, documents and history.
- Agree the number of years with your management or legal adviser; 5 to 10 years is common for bids.

**Deleting a tender permanently** (rare, for example a test tender) has no button, on purpose. Ask your developer. In Supabase they:

1. delete the tender row, which also removes its tasks, documents, comments and history;
2. delete the folder named after the tender's ID in **Storage → tender-documents**.

The activity log keeps a one-line note that the tender was deleted.

---

## 8. The audit log

**Audit log** shows security and account events. Business changes, such as tender edits, are on the **Activity** page instead. Entries are kept for **2 years**, then deleted automatically.

| Tab | What it records |
|---|---|
| **Sign-ins** | Sign-ins and sign-outs; **failed sign-ins**; password set, changed or reset requested |
| **Users & roles** | Invitations, resent invitations, role changes, deactivation, reactivation, anonymisation |
| **Exports & data** | Every Excel / PDF download and every personal-data download |
| **Retention** | Retention setting changes, tenders archived (by the daily job or "Archive now"), tenders restored |

- **Person** filter: everything done **by** or **to** one person.
- **Download:** the current view as an Excel file.
- In the **Who** column:
    - **"Daily job"** means the automatic morning run.
    - **"Unknown"** is a failed sign-in or reset request where nobody was signed in.
    - **"Outside the app"** means a change made directly in Supabase.

**Worth a look once a month:**

- Several **failed sign-ins** to one account → contact the person; they may need a password reset.
- Role changes or deactivations you don't recognise.
- Downloads by someone who has since left.

---

## 9. The daily job: reminders and housekeeping

Every morning at **05:00 UTC** (07:00 in Berlin in summer, 06:00 in winter), the app runs these steps:

1. **Retention:** archives closed tenders past the set number of years.
2. **Clean-up:** deletes audit entries older than 2 years and notifications older than 6 months.
3. **Reminders**, sent as one email per person plus notifications in the bell:
    - tender deadlines: 7, 3 and 1 days before, and when overdue;
    - tasks: the day before and on the day.

**Good to know:**

- People can turn the emails off in their **Profile**. Bell notifications always stay on.
- The reminder days are fixed. Changing them is a small job for your developer (the `app_settings` table).
- **Preview without sending anything:** while signed in as an admin, open `<your app address>/api/cron/reminders?dry=1`.

---

## 10. Backups

**What Supabase does:**

- **Free plan:** no automatic backups.
- **Pro plan:** daily database backups, kept for 7 days. Restore them under **Database → Backups**.
- **No plan backs up the uploaded documents.** Database backups don't include files in Storage.

**What you should do:**

| How often | What | How |
|---|---|---|
| **Weekly** | Back up **all documents** | On the computer that has the project, run:<br>`node --env-file=.env.local scripts/backup-documents.mjs`<br>It saves every version of every document into `backups/documents-<date>/`, in a folder per tender and document, plus `manifest.csv` (the list of files). To keep **one growing copy** instead, put a folder at the end, e.g. `… backup-documents.mjs D:\TenderBackups`. Later runs into that folder only fetch new files. **Keep a copy on a company drive or NAS.** |
| **Weekly, Free plan only** | Export **the database** | Your developer runs `supabase db dump` (needs the Supabase CLI and Docker). The commands are in Supabase's guide "Backup and restore using the CLI". Keep the files with the document backup. |
| **Once a year** | **Test a restore** | Restore into a new, empty Supabase project and check that tenders and documents open. |

The backup script only reads; it never changes or deletes anything. It needs the secret key, so run it only on a trusted computer, and keep the backups as safe as the app itself: they contain the company's tenders.

---

## 11. Monthly security routine

- [ ] **Users:** is anyone still active who has left? Is anyone's role too high?
- [ ] **Audit log:** look at failed sign-ins and account changes (section 8).
- [ ] **Backups:** is the latest document backup there, and was it copied off the computer?
- [ ] **Developer:** runs `npm audit --omit=dev` (should report 0), and runs `supabase/checks/security_check.sql` after any database change (all `OK`).

**When an admin or developer with system access leaves**, also:

- remove them from Supabase, Vercel, GitHub and the Gmail account;
- have the developer **change** `SUPABASE_SECRET_KEY`, `CRON_SECRET` and the Gmail **App Password**.

Keep **2-step verification** on for the Supabase, Vercel, GitHub and Google accounts.

**If you think something is wrong** (a strange sign-in, data where it shouldn't be):

1. Deactivate the accounts concerned.
2. Ask the developer to change the keys above.
3. Save the audit log (**Download**).
4. Tell your management or data protection contact. If personal data may have leaked, GDPR gives **72 hours** to report it to the authority.

---

## 12. Quick answers

| Question | Answer |
|---|---|
| Someone forgot their password | They click **Forgot your password?** on the sign-in page. Nobody, admins included, can see passwords. |
| Someone sees "Your account is not active" | They're deactivated: **Users → Reactivate**. |
| A tender has disappeared | It's probably archived: **Settings → Archived tenders → Restore**. |
| A tender got the wrong status | Use **Change status** again, with a note. The history keeps both changes. |
| Remove a document | Managers and admins: the document's **⋯** menu → **Delete document**. This deletes all its versions and files. |
| Who changed this tender? | The tender's **Activity** tab, or the **Activity** page for all tenders. |
| Who changed this person's role? | **Audit log → Users & roles**, filtered by that person. |
| Where's the privacy notice? | `<your app address>/privacy`, linked under the sign-in page and in Profile. The company details are set in `lib/privacy.ts` (developer). |
