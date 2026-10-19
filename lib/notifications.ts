// =====================================================================
//  lib/notifications.ts
//  Shared helpers for in-app notifications (the bell).
//
//  Notifications are CREATED by the database, never by the browser:
//    assigned           → trigger when a task is assigned to someone
//    mention            → trigger when someone is @mentioned (Step 5.1;
//                         mentions added by an edit: comment-actions.ts)
//    deadline_reminder  → daily reminder job (Step 3.4)
//    task_due           → daily reminder job (Step 3.4)
//  The app only reads them and marks them as read.
// =====================================================================

export type NotificationItem = {
  id: number;
  kind: string;
  title: string;
  body: string | null;
  read_at: string | null;
  created_at: string;
  tender_id: string | null;
  task_id: string | null;
  tender: { reference_no: string; title: string } | null;
};

// Where clicking a notification takes you
export function notificationHref(n: Pick<NotificationItem, "kind" | "tender_id" | "task_id">): string {
  if (!n.tender_id) return "/tasks";
  if (n.task_id || n.kind === "assigned" || n.kind === "task_due") return `/tenders/${n.tender_id}?tab=tasks`;
  if (n.kind === "mention") return `/tenders/${n.tender_id}?tab=comments`;
  return `/tenders/${n.tender_id}`;
}

// "just now", "5 min ago", "3 h ago", "2 days ago", then the date
export function timeAgo(iso: string, now: Date = new Date()): string {
  const seconds = Math.round((now.getTime() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} ${days === 1 ? "day" : "days"} ago`;
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(new Date(iso));
}
