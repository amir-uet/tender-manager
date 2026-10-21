# Tender Management Web Application — Project Plan

**Stack:** Next.js (App Router) + Tailwind CSS on Vercel · Supabase (Postgres, Auth, Storage, Edge Functions)
**Language:** English · **Version:** 1.0 (MVP)

---

## 1. Purpose

Replace spreadsheets, emails and shared folders with one internal system where the team manages tenders, documents, tasks, deadlines and history — from first notice to Won/Lost outcome.

**MVP success criteria**
- Every tender has a single record with status, owner, deadline, documents, tasks and comments.
- Nobody misses a deadline: reminders go out automatically.
- Management sees open / won / lost at a glance.
- Any tender list or record can be exported to Excel or PDF.
- Works on desktop and mobile.

---

## 2. Architecture

| Layer | Choice | Why |
|---|---|---|
| Frontend + API | Next.js on Vercel | One codebase, server components, API routes for exports |
| Database | Supabase Postgres | Relational data, Row Level Security (RLS) for roles/GDPR |
| Auth | Supabase Auth (email + password, magic link optional) | Built-in sessions, MFA option later |
| Files | Supabase Storage (private bucket) | Signed URLs, versioning handled by our own table |
| Reminders | Vercel Cron (daily) → Next.js route `/api/cron/reminders` + Gmail SMTP via nodemailer | Everything in one codebase; Resend later if own domain needed |
| Excel export | `write-excel-file` (server-side) | Small, MIT, no known vulnerabilities (SheetJS 0.18 and exceljs had audit issues) |
| PDF export | `@react-pdf/renderer` on a route + Public Sans fonts | Clean tender summary/list PDFs; no headless browser needed on Vercel |
| UI kit | shadcn/ui + Tailwind | Fast, accessible, consistent |
| Validation | Zod (shared client/server) | One schema for forms and API |
| Version control | GitHub → Vercel auto-deploy (preview per branch) | Easy handover to client |

Environments: `dev` (local + Supabase dev project) → `staging` (Vercel preview) → `production`.

---

## 3. Users & Roles

| Role | Can do |
|---|---|
| **Admin** | Everything + manage users, roles, settings, delete/archive tenders, view audit log |
| **Manager** | Create/edit any tender, assign owners, change status, manage tasks/documents, export |
| **Member** | Edit tenders they own or are assigned to, add tasks/comments/documents, export |
| **Viewer** | Read-only access, dashboard, search, export |

Enforced twice: in the UI (hide/disable) **and** in the database (RLS policies). The database is the source of truth.

---

## 4. Data Model (core tables)

| Table | Key fields |
|---|---|
| `profiles` | id (= auth user id), full_name, email, role, is_active, created_at |
| `tenders` | id, reference_no, title, client_name, description, category, status, priority, estimated_value, currency, submission_deadline, owner_id, outcome_date, outcome_note, created_by, created_at, updated_at, archived_at |
| `tender_members` | tender_id, user_id, role_on_tender (lead / contributor) |
| `tender_status_history` | tender_id, from_status, to_status, changed_by, note, changed_at |
| `tasks` | id, tender_id, title, description, assignee_id, due_date, priority, status (open / done), completed_at, created_by |
| `documents` | id, tender_id, name, category (RFP / proposal / pricing / legal / other), current_version_id, created_by |
| `document_versions` | id, document_id, version_no, storage_path, file_size, mime_type, uploaded_by, change_note, uploaded_at |
| `comments` | id, tender_id, parent_id (threads), body, author_id, created_at, edited_at |
| `activity_log` | id, tender_id, actor_id, action, entity_type, entity_id, details (jsonb), created_at |
| `reminders` | id, tender_id / task_id, user_id, remind_at, channel, sent_at |
| `tags` + `tender_tags` | optional labelling (sector, region) |

Notes
- Activity log is filled by Postgres triggers (insert/update on tenders, tasks, documents, comments) so it can never be skipped.
- Documents are never overwritten — every upload creates a new `document_versions` row; the old file stays in Storage.
- Soft delete (`archived_at`) instead of hard delete for tenders; hard delete only by Admin, logged.

---

## 5. Tender Workflow

```
Identified → Qualifying → In Progress → Under Review → Submitted → Won
                                                              ↘ Lost
     any stage ───────────────────────────────────────────→ Cancelled / No-Bid
```

Rules
- Status change requires a note (stored in `tender_status_history`).
- Moving to **Submitted** requires at least one document in the "proposal" category.
- Moving to **Won / Lost** requires an outcome date; optional reason (dropdown + free text) for Lost — feeds later analysis.
- Deadline colour coding: green > 7 days, amber ≤ 7 days, red ≤ 2 days / overdue.

---

## 6. Feature Breakdown by Module

### 6.1 Authentication & Users
- Email/password login, password reset, session timeout.
- Admin invites users by email; sets role; deactivates (never deletes) accounts.
- Profile page: name, avatar, notification preferences.

### 6.2 Tenders
- List view: table with sortable columns, status chips, deadline countdown, owner avatar.
- Detail view (tabs): Overview · Tasks · Documents · Comments · Activity.
- Create/edit form with validation; duplicate-reference check.
- Assign owner + team members.

### 6.3 Tasks & Deadlines
- Tasks per tender with assignee, due date, priority, checkbox completion.
- "My Tasks" page across all tenders.
- Reminder engine (daily cron at 07:00 client local time):
  - Tender submission deadline: 7 / 3 / 1 days before, and on overdue.
  - Task due date: 1 day before and on the day.
  - Email + in-app notification bell.

### 6.4 Documents
- Drag-and-drop upload (PDF, DOCX, XLSX, images; max size configurable, default 25 MB).
- Version history list with uploader, date, change note, download of any version.
- "Restore this version" = creates a new version copied from the old one (history preserved).
- Signed URLs with short expiry; no public links.

### 6.5 Comments & Activity
- Threaded comments with @mention (triggers notification).
- Activity feed per tender and a global feed for Admins/Managers.

### 6.6 Dashboard
- KPI cards: Open, Submitted (awaiting result), Won, Lost, Win rate %, Pipeline value.
- Charts: tenders by status, won/lost by month, value by client.
- Widgets: deadlines in next 14 days, my open tasks, recent activity.
- Date-range and owner filters.

### 6.7 Search & Filters
- Global search bar (tender title, reference, client, document names, comments) using Postgres full-text search.
- Filters: status, owner, client, category, tag, deadline range, value range.
- Saved filter presets per user.

### 6.8 Exports
- **Excel:** filtered tender list; task list; single-tender pack (overview + tasks + documents + status history as separate sheets).
- **PDF:** single-tender summary report; dashboard snapshot; tender list.
- Exports respect the user's role (a Viewer only exports what they can see).

### 6.9 Responsive Design
- Mobile-first layouts; table → card list on small screens; bottom navigation on mobile.
- Tested on Chrome/Safari/Edge, iOS and Android browsers.

---

## 7. Security & GDPR

| Requirement | Implementation |
|---|---|
| Access control | RLS on every table; role checked in policies |
| Data in transit / at rest | HTTPS (Vercel), Supabase encryption at rest |
| Least privilege | No `service_role` key in the browser; server-only actions via Edge Functions / route handlers |
| Audit trail | `activity_log` + `tender_status_history`, immutable (no update/delete policies) |
| Personal data minimisation | Only name, email, role stored for users |
| Right of access / portability | Admin "Export user data" button (JSON) |
| Right to erasure | Admin "Anonymise user" — replaces name/email with placeholder, keeps records intact |
| Retention | Configurable archive rule (e.g. Lost tenders archived after N years); documented in a retention policy page |
| Data location | Supabase project region selectable (EU region recommended for EU clients) |
| Backups | Supabase daily backups; documented restore procedure |
| Secrets | Vercel/Supabase environment variables only, never in repo |
| Input safety | Zod validation, parameterised queries, file type/size checks, virus-scan hook optional |
| Sessions | Short-lived JWT + refresh; logout everywhere on password change |
| Privacy notice | In-app page describing what is stored and why |

---

## 8. Screens (MVP)

1. Login / Reset password
2. Dashboard
3. Tenders list (+ filters, export)
4. Tender detail (Overview, Tasks, Documents, Comments, Activity)
5. Create / Edit tender
6. My Tasks
7. Notifications
8. Admin → Users & Roles
9. Admin → Settings (statuses, categories, reminder timings, retention)
10. Admin → Audit log
11. Profile & preferences
12. Privacy notice

---

## 9. Project Structure

```
/app
  /(auth)/login, /reset
  /(app)/dashboard, /tenders, /tenders/[id], /tasks, /notifications, /admin/*, /profile
  /api/export/excel, /api/export/pdf
/components      (ui, tender, task, document, comment, dashboard)
/lib             (supabase clients, zod schemas, permissions, formatters)
/supabase
  /migrations    (SQL: tables, RLS, triggers, indexes)
  /functions     (reminders, anonymise-user, export-user-data)
/docs            (setup, admin guide, retention policy)
```

---

## 10. Milestones & Timeline (indicative, ~6–7 weeks part-time)

| # | Milestone | Deliverable | Est. |
|---|---|---|---|
| 0 | Setup | Repo, Supabase project, Vercel deploy, base layout, auth working | 3 days |
| 1 | Data & roles | Migrations, RLS, seed data, Admin user management | 4 days |
| 2 | Tenders core | CRUD, status workflow, status history, list + detail pages | 6 days |
| 3 | Tasks & reminders | Tasks UI, My Tasks, cron reminder emails, notifications | 5 days |
| 4 | Documents | Upload, versions, restore, signed downloads | 4 days |
| 5 | Comments & activity | Threads, mentions, trigger-based log, feeds | 3 days |
| 6 | Dashboard, search, filters | KPIs, charts, full-text search, saved filters | 5 days |
| 7 | Exports | Excel + PDF endpoints and buttons | 4 days |
| 8 | GDPR & hardening | Anonymise/export user, retention, audit page, security review | 3 days |
| 9 | Responsive QA & handover | Mobile pass, bug fixes, docs, admin guide, walkthrough video | 4 days |

Each milestone ends with a deployed preview URL for review.

---

## 11. Handover Package

- Source code on GitHub with README (setup, env vars, deploy).
- Database migrations + seed script.
- Admin guide (users, settings, retention, backups).
- User guide (short, with screenshots).
- Privacy & retention policy document.
- Recorded walkthrough video.

---

## 12. Confirmed Decisions

| Topic | Decision |
|---|---|
| Team size | ~10 users |
| Volume | 4–6 tenders per month (~60/year) → Supabase free tier for MVP; storage usage shown on Admin page |
| Tender side | Company **bids on** tenders (sales side) |
| Data region | EU — Supabase project in Frankfurt (eu-central-1), Vercel functions in `fra1` |
| Reminder email | Gmail account via SMTP App Password (2FA required); swap to Resend + own domain later if needed |
| Starting data | None — no import step |
| Structure | Single company / single team — no multi-department separation |
| Channels | Email only (no Slack/Teams) |
| Approval workflow | Not required in MVP |

---

## 13. Build Progress

**Live URL:** https://tender-manager-amir-uet.vercel.app/

| Milestone | Status | Notes |
|---|---|---|
| 0 — Setup | ✅ Done (18 Oct 2026) | Next.js 16.4.2, Supabase schema `0001_initial_schema.sql`, login/logout, protected routes (`proxy.ts`), Vercel deploy (fra1), Supabase Site URL + redirect URLs set |
| 1 — App shell & users | ✅ Done (18 Oct 2026) | Sidebar + mobile bottom bar, user menu, brand theme (Public Sans, ledger-green palette), Admin → Users (roles, deactivate, invite by email, resend), accept-invite + set-password pages, forgot password, Profile (name, reminder opt-out, change password) |
| 2 — Tenders core | ✅ Done (18 Oct 2026) | List (tabs Open/Submitted/Won/Lost/All, search, deadline countdown red ≤2d / amber ≤7d), New + Edit form (next reference suggestion, company time zone `NEXT_PUBLIC_APP_TIMEZONE`), detail page with tabs, Change status via `change_tender_status` RPC (note required, Submitted needs proposal doc, Won/Lost need date, lost reasons), status history timeline, tender team (owner/manager/admin add & remove) |
| 3 — Tasks & reminders | ✅ Done (19 Oct 2026) | Tasks tab (add/edit/tick/delete, assignee notified by trigger), My tasks (Overdue/Today/7 days/Later, Mine/Everyone), notification bell (Base UI popover, polls every 60 s), daily reminders via **Vercel Cron → `/api/cron/reminders`** (05:00 UTC; deadlines 7/3/1 d buckets + overdue, tasks 1/0 d; one digest email per person via Gmail SMTP 465 + nodemailer; dedupe in `reminder_log`; respects `notify_email`; admin preview `?dry=1`) |
| 4 — Documents | ✅ Done (19 Oct 2026) | Private bucket `tender-documents` (25 MB), browser → Storage direct upload (avoids Vercel 4.5 MB limit), path `<tender>/<document>/<rand>-<name>`, type/size checks in browser + server, documents grouped by category, View/Download via `/api/documents/<versionId>` (60 s signed URL), delete = managers/admins (rows + files). **4.2:** ⋯ menu → Upload new version ("What changed?" note), Version history dialog (all versions, download any), Restore = storage copy + new version "Restored from vN" (history never overwritten) |
| 5 — Comments & activity | ✅ Done (19 Oct 2026) | **5.1** Comments tab: threads (one reply level), @mention picker (server decides mentions from "@Name" text), bell notification via trigger + mention email via `after()` (respects `notify_email`), mentions added by an edit notified via admin client, edit own / delete own or admin, `#comment-<id>` anchors. **5.2** Activity tab: `lib/activity.ts` turns `activity_log` + `tender_status_history` into sentences (old → new values, notes, outcome), filters, deleted comments never re-quoted, latest 300. **5.3** `/activity` page (admins + managers, sidebar Administration): all tenders, 100 per page, `?before=<id>` paging, tender line per change |
| 6 — Dashboard, search, filters | ✅ Done (20 Oct 2026) | **6.1** Dashboard: KPI tiles (Open/Submitted/Won/Lost/Win rate/Pipeline, per currency), period + owner filters in URL, upcoming deadlines, my open tasks, latest changes (`lib/dashboard.ts` pure + unit-tested). **6.2** Hand-built charts (no library), colours validated for colour-blindness/contrast vs white card: won/lost per month (period shaded), open bids by stage (ordinal green ramp), value in play by client; every chart has a Table view, hover + keyboard tooltips. **6.3** Tenders list: every-word search across title/client/reference/description (partial words), Filters panel (owner, client, category, priority, deadline, value, sort), chips, tab counts follow filters (`lib/tender-filters.ts`; verified against real PostgREST 12). **6.4** Header search (/ shortcut) → `/search`: tenders, tasks, documents, comments, highlighted, archived excluded. **6.5** Saved filters (private via RLS), one-click pills, same name = update, delete with Undo |
| 7 — Exports | ✅ Done (21 Oct 2026) | **7.1** Tenders list → Excel (`write-excel-file`, MIT, 0 vulnerabilities): same tab/search/filters/sort as on screen (shared query `lib/tender-query.ts`), real date/number cells in company time, frozen header + filter arrows, About sheet; text never written as a formula. Also fixed: sign-in keeps the page's `?query` in `next`, and `lib/safe-next.ts` blocks open-redirect tricks (`/\\evil`, tab, `/.//`). **7.2** Single-tender Excel pack (Overview, Tasks, Documents, Versions, Status history) from `lib/tender-pack-data.ts`; every sheet prints one page wide. **7.3** Single-tender PDF summary (`@react-pdf/renderer`, MIT, 0 vulnerabilities) with Public Sans TTFs in `assets/fonts/` (full European characters; traced into the Vercel bundle automatically); Export menu (PDF / Excel). **7.4** Tenders list PDF (A4 landscape, column titles repeat on every page, totals per currency, deadline urgency); shared PDF parts in `lib/pdf/shared.tsx`, shared list loader `lib/tender-list-export.ts`. **7.5** My tasks → Excel (shared loader `lib/my-tasks.ts`). **7.6** Dashboard Print / Save as PDF: `app/print.css` (A4 landscape, colours kept, cards never split), frame hidden on paper, snapshot line with filters |
| 8 — GDPR & hardening | ⏳ Next | Export/anonymise user, retention rule, audit log page, security review |

**Setup done along the way (Milestone 1)**
- Supabase: public sign-ups OFF; custom SMTP = Gmail app password; email templates "Invite user" + "Reset password" point to `/auth/confirm?token_hash=…&type=…&next=/set-password`
- `SUPABASE_SECRET_KEY` in `.env.local` + Vercel (server-only; used for invites)
- Vercel: Deployment Protection → Vercel Authentication **disabled** (it blocked the `*.vercel.app` production URL for invited users)

**Toolchain notes (current project setup — do not change)**
- Tailwind v4 runs through the **`@tailwindcss/turbopack`** loader configured in `next.config.ts` — no `postcss.config.mjs`.
- shadcn components import **`cn`** from the official `cn` package (replaces `clsx` + `tailwind-merge`); `lib/utils.ts` re-exports it.
- shadcn v4 uses **Base UI** primitives; Zod v4.

---

## 14. Out of Scope (v1) — candidates for v2

- E-signatures, external client portal, OCR of tender documents, AI summarisation of RFPs, calendar sync, multi-language UI, SSO (Google/Microsoft).
