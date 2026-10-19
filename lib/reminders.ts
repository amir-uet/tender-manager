// =====================================================================
//  lib/reminders.ts
//  The reminder RULES, as plain logic with no database or email code,
//  so they're easy to read and to test.
//
//  Given today's date and the open tenders/tasks, it works out who
//  should be reminded about what.
//
//  TENDER DEADLINES (owner + team members)
//    Settings → reminder_days_before_deadline, default [7, 3, 1].
//    Each tender falls into the nearest "bucket": 6 or 7 days left → the
//    7-day reminder, 2–3 days → 3-day, 0–1 → 1-day. Because each bucket
//    is sent only once, a missed daily run is caught up the next day,
//    and nobody gets the 7- and 3-day reminders on the same morning.
//    Passed deadline on a still-open tender → one "deadline passed".
//
//  TASKS (the assignee)
//    Settings → task_reminder_days_before, default [1, 0]
//    → "due tomorrow" and "due today".
//
//  NEVER TWICE: every reminder has a unique key (rule + the date it's
//  about). The database table reminder_log remembers which keys were
//  sent. If someone moves a deadline, the date in the key changes, so
//  the new deadline gets its own reminders.
// =====================================================================

export type PlanTender = {
  id: string;
  reference_no: string;
  title: string;
  status: string;
  deadlineDay: string;   // deadline as "YYYY-MM-DD" in the company time zone
  recipientIds: string[]; // owner + team members
};

export type PlanTask = {
  id: string;
  title: string;
  due_date: string;       // "YYYY-MM-DD"
  status: string;
  tender_id: string;
  tender_reference: string;
  assignee_id: string | null;
};

export type Reminder = {
  userId: string;
  entityType: "tender" | "task";
  entityId: string;
  rule: string;           // unique key part, e.g. "deadline_3d@2026-10-30"
  kind: "deadline_reminder" | "task_due";
  title: string;          // "Deadline in 2 days"
  body: string;           // "TND-2026-001 ERP Implementation..."
  tenderId: string;
  taskId: string | null;
  daysLeft: number;       // for sorting the email (most urgent first)
};

const OPEN_TENDER = ["identified", "qualifying", "in_progress", "under_review"];

// Whole days between two "YYYY-MM-DD" values
function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / 86_400_000);
}

// Smallest bucket that still covers `days` (buckets [1,3,7], days 2 → 3)
function bucketFor(days: number, buckets: number[]): number | null {
  const sorted = [...buckets].sort((a, b) => a - b);
  return sorted.find((n) => days <= n) ?? null;
}

function dayWords(days: number, noun: "Deadline" | "Task due"): string {
  if (days === 0) return `${noun} today`;
  if (days === 1) return `${noun} tomorrow`;
  return `${noun} in ${days} days`;
}

export function planReminders(input: {
  today: string;
  deadlineDays: number[];
  taskDays: number[];
  tenders: PlanTender[];
  tasks: PlanTask[];
  activeUserIds: Set<string>;
}): Reminder[] {
  const out: Reminder[] = [];
  const seen = new Set<string>(); // no duplicates per user + key

  const push = (r: Reminder) => {
    const key = `${r.userId}|${r.entityType}|${r.entityId}|${r.rule}`;
    if (!input.activeUserIds.has(r.userId) || seen.has(key)) return;
    seen.add(key);
    out.push(r);
  };

  // ---- Tender deadlines ----
  for (const t of input.tenders) {
    if (!OPEN_TENDER.includes(t.status)) continue;
    const days = daysBetween(input.today, t.deadlineDay);

    let rule: string;
    let title: string;
    if (days < 0) {
      rule = `overdue@${t.deadlineDay}`;
      title = "Deadline passed, tender still open";
    } else {
      const bucket = bucketFor(days, input.deadlineDays);
      if (bucket === null) continue; // too far away
      rule = `deadline_${bucket}d@${t.deadlineDay}`;
      title = dayWords(days, "Deadline");
    }

    for (const userId of new Set(t.recipientIds)) {
      push({
        userId, entityType: "tender", entityId: t.id, rule, kind: "deadline_reminder",
        title, body: `${t.reference_no} ${t.title}`, tenderId: t.id, taskId: null, daysLeft: days,
      });
    }
  }

  // ---- Tasks ----
  for (const task of input.tasks) {
    if (task.status !== "open" || !task.assignee_id) continue;
    const days = daysBetween(input.today, task.due_date);
    if (days < 0) continue;
    const bucket = bucketFor(days, input.taskDays);
    if (bucket === null) continue;

    push({
      userId: task.assignee_id, entityType: "task", entityId: task.id,
      rule: `task_${bucket}d@${task.due_date}`, kind: "task_due",
      title: dayWords(days, "Task due"), body: `${task.title} (${task.tender_reference})`,
      tenderId: task.tender_id, taskId: task.id, daysLeft: days,
    });
  }

  // Most urgent first
  return out.sort((a, b) => a.daysLeft - b.daysLeft);
}

// Settings arrive as JSON; keep only sensible whole numbers 0–60
export function parseDays(value: unknown, fallback: number[]): number[] {
  if (!Array.isArray(value)) return fallback;
  const days = value.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 60);
  return days.length > 0 ? [...new Set(days)] : fallback;
}
