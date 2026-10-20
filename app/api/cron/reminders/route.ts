// =====================================================================
//  app/api/cron/reminders/route.ts       URL: /api/cron/reminders
//
//  The daily reminder job. Vercel calls it once a day (see vercel.json).
//
//  Who may run it:
//    - Vercel's scheduler: sends "Authorization: Bearer <CRON_SECRET>"
//    - A signed-in ADMIN, by opening the URL in the browser:
//        /api/cron/reminders?dry=1   → preview only, nothing sent
//        /api/cron/reminders         → really runs it now
//  Everyone else gets "401 Not authorised".
//
//  What one run does:
//    1. Loads open tenders with deadlines soon, and open tasks due soon
//    2. Works out the reminders (lib/reminders.ts — the rules)
//    3. Claims each reminder in reminder_log, so it is NEVER sent twice,
//       even if the job runs twice
//    4. Adds the new ones to each person's notification bell
//    5. Emails each person ONE digest (unless they turned emails off)
//
//  STEP 8.2: before the reminders, the RETENTION RULE runs: closed
//  tenders older than the set number of years are archived (rule and
//  permissions in supabase/migrations/0004_retention.sql; years on
//  Admin → Settings). With ?dry=1 it only counts what's due. Its result
//  is in the job's reply under "retention".
//
//  STEP 8.3: the job's archiving is recorded in the audit log, and audit
//  entries older than 2 years are removed (lib/audit.ts).
//
//  STEP 8.5: notifications older than 6 months are removed too, as the
//  privacy notice says (lib/privacy.ts). The tenders, tasks and
//  comments they point to are not touched.
//
//  Uses the secret-key admin client: the job runs for everyone, with no
//  signed-in user, so Row Level Security can't apply here. Access is
//  controlled by the check at the top instead.
// =====================================================================

import { NextResponse, type NextRequest } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { createAdminClient, hasAdminKey } from "@/lib/supabase/admin";
import { createMailer, isMailerConfigured } from "@/lib/mailer";
import { buildReminderEmail } from "@/lib/reminder-email";
import { parseDays, planReminders, type PlanTask, type PlanTender, type Reminder } from "@/lib/reminders";
import { formatDay, todayIso, utcIsoToZonedInput } from "@/lib/dates";
import { audit, purgeOldAuditEvents } from "@/lib/audit";
import { purgeOldNotifications } from "@/lib/privacy";

export const dynamic = "force-dynamic"; // never cache this route
export const maxDuration = 60;          // seconds; plenty for a team of ~10

const OPEN_TENDER = ["identified", "qualifying", "in_progress", "under_review"];

export async function GET(request: NextRequest) {
  // ---------------------------------------------------------------
  // 0. Who is calling?
  // ---------------------------------------------------------------
  const secret = process.env.CRON_SECRET;
  const isScheduler = !!secret && request.headers.get("authorization") === `Bearer ${secret}`;
  if (!isScheduler) {
    const me = await getCurrentProfile();
    if (!me || !me.is_active || me.role !== "admin") {
      return NextResponse.json({ ok: false, error: "Not authorised" }, { status: 401 });
    }
  }
  if (!hasAdminKey()) {
    return NextResponse.json({ ok: false, error: "SUPABASE_SECRET_KEY is not set" }, { status: 500 });
  }

  const dryRun = request.nextUrl.searchParams.get("dry") === "1";
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || request.nextUrl.origin).replace(/\/$/, "");
  const admin = createAdminClient();
  const today = todayIso();

  // ---------------------------------------------------------------
  // 0b. Housekeeping: the retention rule (Step 8.2). Runs first and on
  //     its own, so a reminder problem can never stop it (or the other
  //     way round).
  // ---------------------------------------------------------------
  const retention = await runRetention(admin, dryRun);

  // ---------------------------------------------------------------
  // 1. Load settings, tenders, tasks
  // ---------------------------------------------------------------
  const { data: settings } = await admin
    .from("app_settings")
    .select("key, value")
    .in("key", ["reminder_days_before_deadline", "task_reminder_days_before"]);
  const setting = (key: string) => settings?.find((s) => s.key === key)?.value;
  const deadlineDays = parseDays(setting("reminder_days_before_deadline"), [7, 3, 1]);
  const taskDays = parseDays(setting("task_reminder_days_before"), [1, 0]);

  // Deadlines between 7 days ago (for "passed") and the furthest reminder
  const from = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const until = new Date(Date.now() + (Math.max(...deadlineDays) + 1) * 86_400_000).toISOString();
  const lastTaskDay = new Date(Date.parse(`${today}T00:00:00Z`) + Math.max(...taskDays) * 86_400_000)
    .toISOString()
    .slice(0, 10);

  const [{ data: tenderRows, error: tenderError }, { data: taskRows, error: taskError }] = await Promise.all([
    admin
      .from("tenders")
      .select("id, reference_no, title, status, submission_deadline, owner_id")
      .in("status", OPEN_TENDER)
      .is("archived_at", null)
      .gte("submission_deadline", from)
      .lte("submission_deadline", until),
    admin
      .from("tasks")
      .select("id, title, due_date, status, tender_id, assignee_id, tender:tenders!tasks_tender_id_fkey(reference_no, archived_at)")
      .eq("status", "open")
      .not("assignee_id", "is", null)
      .gte("due_date", today)
      .lte("due_date", lastTaskDay),
  ]);
  if (tenderError || taskError) {
    console.error("reminders: load failed", tenderError ?? taskError);
    return NextResponse.json({ ok: false, error: "Could not load data", retention }, { status: 500 });
  }

  const tenderIds = (tenderRows ?? []).map((t) => t.id as string);
  const { data: memberRows } = tenderIds.length
    ? await admin.from("tender_members").select("tender_id, user_id").in("tender_id", tenderIds)
    : { data: [] as { tender_id: string; user_id: string }[] };

  const tenders: PlanTender[] = (tenderRows ?? []).map((t) => ({
    id: t.id,
    reference_no: t.reference_no,
    title: t.title,
    status: t.status,
    deadlineDay: utcIsoToZonedInput(t.submission_deadline).date, // company-time date
    recipientIds: [t.owner_id, ...(memberRows ?? []).filter((m) => m.tender_id === t.id).map((m) => m.user_id)].filter(Boolean),
  }));

  type TaskRow = { id: string; title: string; due_date: string; status: string; tender_id: string; assignee_id: string | null;
    tender: { reference_no: string; archived_at: string | null } | null };
  const tasks: PlanTask[] = ((taskRows ?? []) as unknown as TaskRow[])
    .filter((t) => t.tender && !t.tender.archived_at)
    .map((t) => ({ ...t, tender_reference: t.tender!.reference_no }));

  // Everyone involved, only if active
  const userIds = [...new Set([...tenders.flatMap((t) => t.recipientIds), ...tasks.map((t) => t.assignee_id!)])];
  const { data: people } = userIds.length
    ? await admin
        .from("profiles")
        .select("id, full_name, email, notify_email")
        .in("id", userIds)
        .eq("is_active", true)
        .is("anonymised_at", null)
    : { data: [] as { id: string; full_name: string; email: string; notify_email: boolean }[] };
  const personById = new Map((people ?? []).map((p) => [p.id as string, p]));

  // ---------------------------------------------------------------
  // 2. Work out the reminders
  // ---------------------------------------------------------------
  const planned = planReminders({
    today, deadlineDays, taskDays, tenders, tasks,
    activeUserIds: new Set(personById.keys()),
  });

  if (dryRun) {
    return NextResponse.json({
      ok: true, dryRun: true, today, deadlineDays, taskDays, retention,
      note: "Preview only. Already-sent reminders are not filtered out here.",
      reminders: planned.map((r) => ({ to: personById.get(r.userId)?.email, title: r.title, about: r.body, rule: r.rule })),
    });
  }

  // ---------------------------------------------------------------
  // 3. Claim them. ignoreDuplicates = ON CONFLICT DO NOTHING, and only
  //    rows actually inserted come back → those are the NEW reminders.
  // ---------------------------------------------------------------
  let fresh: Reminder[] = [];
  if (planned.length > 0) {
    const { data: claimed, error: claimError } = await admin
      .from("reminder_log")
      .upsert(
        planned.map((r) => ({ user_id: r.userId, entity_type: r.entityType, entity_id: r.entityId, rule: r.rule })),
        { onConflict: "user_id,entity_type,entity_id,rule", ignoreDuplicates: true }
      )
      .select("user_id, entity_type, entity_id, rule");
    if (claimError) {
      console.error("reminders: claim failed", claimError);
      return NextResponse.json({ ok: false, error: "Could not record reminders", retention }, { status: 500 });
    }
    const keys = new Set((claimed ?? []).map((c) => `${c.user_id}|${c.entity_type}|${c.entity_id}|${c.rule}`));
    fresh = planned.filter((r) => keys.has(`${r.userId}|${r.entityType}|${r.entityId}|${r.rule}`));
  }

  // ---------------------------------------------------------------
  // 4. In-app notifications (the bell) for every new reminder
  // ---------------------------------------------------------------
  if (fresh.length > 0) {
    const { error } = await admin.from("notifications").insert(
      fresh.map((r) => ({
        user_id: r.userId, tender_id: r.tenderId, task_id: r.taskId, kind: r.kind, title: r.title, body: r.body,
      }))
    );
    if (error) console.error("reminders: notifications insert failed", error);
  }

  // ---------------------------------------------------------------
  // 5. One email per person (if they want emails)
  // ---------------------------------------------------------------
  const byUser = new Map<string, Reminder[]>();
  for (const r of fresh) byUser.set(r.userId, [...(byUser.get(r.userId) ?? []), r]);

  let emailsSent = 0;
  const emailErrors: string[] = [];
  let optedOut = 0;

  if (byUser.size > 0 && isMailerConfigured()) {
    const mailer = createMailer();
    for (const [userId, items] of byUser) {
      const person = personById.get(userId);
      if (!person?.email) continue;
      if (!person.notify_email) { optedOut++; continue; }

      const email = buildReminderEmail({
        name: (person.full_name || person.email).split(" ")[0],
        reminders: items, siteUrl, dateLabel: formatDay(today),
      });
      try {
        await mailer.send(person.email, email.subject, email.html, email.text);
        emailsSent++;
      } catch (e) {
        // Un-claim this person's reminders so tomorrow's run tries again
        emailErrors.push(`${person.email}: ${(e as Error).message}`);
        for (const r of items) {
          await admin.from("reminder_log").delete()
            .eq("user_id", r.userId).eq("entity_type", r.entityType).eq("entity_id", r.entityId).eq("rule", r.rule);
        }
      }
    }
    mailer.close();
  } else if (byUser.size > 0) {
    emailErrors.push("SMTP is not configured (SMTP_HOST / SMTP_USER / SMTP_PASS)");
  }

  if (emailErrors.length) console.error("reminders: email errors", emailErrors);

  return NextResponse.json({
    ok: emailErrors.length === 0,
    today,
    remindersDue: planned.length,
    newReminders: fresh.length,
    notificationsCreated: fresh.length,
    emailsSent,
    emailsSkippedOptedOut: optedOut,
    emailErrors,
    retention,
  });
}

// ---------------------------------------------------------------------
// The retention rule (Step 8.2). The database does the work, with the
// same rule as Admin → Settings: archive_due_tenders() archives and
// returns how many; tenders_due_for_archive() only lists them (dry run).
// Never throws: a problem is reported in the reply and the server log.
// ---------------------------------------------------------------------
async function runRetention(
  admin: ReturnType<typeof createAdminClient>,
  dryRun: boolean
): Promise<
  | { archived: number; dueNow?: number; auditEntriesRemoved?: number; notificationsRemoved?: number }
  | { error: string }
> {
  try {
    if (dryRun) {
      const { data, error } = await admin.rpc("tenders_due_for_archive");
      if (error) throw error;
      return { archived: 0, dueNow: (data ?? []).length };
    }
    const { data, error } = await admin.rpc("archive_due_tenders");
    if (error) throw error;
    const archived = Number(data ?? 0);
    // Step 8.3: the audit log records the job's archiving (no person =
    // "Daily job"), and the job removes audit entries older than 2 years
    if (archived > 0) await audit("tenders_archived", { details: { count: archived } });
    const auditEntriesRemoved = await purgeOldAuditEvents(admin);
    // Step 8.5: notifications older than 6 months (lib/privacy.ts)
    const notificationsRemoved = await purgeOldNotifications(admin);
    return { archived, auditEntriesRemoved, notificationsRemoved };
  } catch (e) {
    const message = (e as { message?: string }).message ?? "failed";
    console.error("retention failed:", message);
    return { error: message };
  }
}
