// =====================================================================
//  lib/audit-labels.ts                                        Step 8.3
//  Plain-English wording for the audit log, shared by the Audit log
//  page and its Excel download (pure functions — no database).
//
//    { action: "role_changed", details: {from: "member", to: "manager"} }
//    → who:  "Amir Shahzad"
//      what: "Changed Bilal Ahmed's role from Member to Manager"
// =====================================================================

import { ROLE_LABELS, type UserRole } from "@/lib/roles";

// Every kind of entry, grouped for the filter tabs
export const AUDIT_CATEGORIES = [
  { key: "signins", label: "Sign-ins", actions: ["sign_in", "sign_in_failed", "sign_out", "password_set", "password_changed", "password_reset_requested"] },
  { key: "users", label: "Users & roles", actions: ["user_invited", "invite_resent", "role_changed", "user_deactivated", "user_reactivated", "user_anonymised"] },
  { key: "data", label: "Exports & data", actions: ["personal_data_exported", "export_downloaded"] },
  { key: "retention", label: "Retention", actions: ["retention_changed", "tenders_archived", "tender_restored"] },
] as const;

export type AuditCategory = (typeof AUDIT_CATEGORIES)[number]["key"];
export type AuditAction = (typeof AUDIT_CATEGORIES)[number]["actions"][number];

export const isAuditCategory = (v: unknown): v is AuditCategory => AUDIT_CATEGORIES.some((c) => c.key === v);
export const actionsOf = (category: AuditCategory): readonly string[] =>
  AUDIT_CATEGORIES.find((c) => c.key === category)!.actions;
export const categoryOf = (action: string): AuditCategory | null =>
  AUDIT_CATEGORIES.find((c) => (c.actions as readonly string[]).includes(action))?.key ?? null;

// What each export is called ("downloaded the tender list (Excel)")
const EXPORT_LABELS: Record<string, string> = {
  tender_list_excel: "the tender list (Excel)",
  tender_list_pdf: "the tender list (PDF)",
  tender_pack_excel: "the Excel pack of",
  tender_summary_pdf: "the PDF summary of",
  task_list_excel: "the task list (Excel)",
  audit_log_excel: "the audit log (Excel)",
};

export type AuditEvent = {
  action: string;
  details: Record<string, unknown> | null;
  actorId: string | null;
  subjectUserId: string | null;
};

const roleLabel = (r: unknown) => ROLE_LABELS[r as UserRole] ?? String(r ?? "?");
const str = (v: unknown) => (typeof v === "string" ? v : v === null || v === undefined ? "" : String(v));
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "Who" column. actor = the person's current name (null = no person). */
export function auditWho(e: AuditEvent, actor: string | null): string {
  if (actor) return actor;
  if (e.action === "tenders_archived") return "Daily job";
  if (e.action === "sign_in_failed" || e.action === "password_reset_requested") return "Unknown";
  // A change made directly in the database (e.g. Supabase dashboard)
  return "Outside the app";
}

/** "What" column, as a sentence. subject = the affected person's current name. */
export function auditWhat(e: AuditEvent, subject: string | null): string {
  const d = e.details ?? {};
  const who = subject ?? "a person";
  const self = !!e.subjectUserId && e.subjectUserId === e.actorId;

  switch (e.action) {
    // ---- Sign-ins ----
    case "sign_in":
      return "Signed in";
    case "sign_in_failed":
      return subject ? `Failed sign-in to ${subject}'s account` : "Failed sign-in (no account with that email)";
    case "sign_out":
      return "Signed out";
    case "password_set":
      return "Set a new password (from an invitation or reset email)";
    case "password_changed":
      return "Changed their password";
    case "password_reset_requested":
      return subject ? `Password reset email requested for ${subject}` : "Password reset requested (no account with that email)";

    // ---- Users & roles ----
    case "user_invited":
      return `Invited ${who} as ${roleLabel(d.role)}`;
    case "invite_resent":
      return `Sent ${who} the invitation again`;
    case "role_changed":
      return `Changed ${self ? "their own" : `${who}'s`} role from ${roleLabel(d.from)} to ${roleLabel(d.to)}`;
    case "user_deactivated":
      return `Deactivated ${who}`;
    case "user_reactivated":
      return `Reactivated ${who}`;
    case "user_anonymised":
      return "Anonymised a person's account (now “Former user”)";

    // ---- Exports & data ----
    case "personal_data_exported":
      return self ? "Downloaded their own personal data" : `Downloaded ${who}'s personal data`;
    case "export_downloaded": {
      const what = EXPORT_LABELS[str(d.what)] ?? "a file";
      const ref = str(d.reference);
      const rows = typeof d.rows === "number" ? ` — ${plural(d.rows, "row", "rows")}` : "";
      return `Downloaded ${what}${ref ? ` ${ref}` : ""}${rows}`;
    }

    // ---- Retention ----
    case "retention_changed": {
      const years = (v: unknown) => (Number(v) === 0 ? "off" : plural(Number(v), "year", "years"));
      return `Changed retention from ${years(d.from)} to ${years(d.to)}`;
    }
    case "tenders_archived": {
      const n = Number(d.count ?? 0);
      return `Archived ${plural(n, "closed tender", "closed tenders")}${e.actorId ? " (Archive now)" : " (retention rule)"}`;
    }
    case "tender_restored":
      return `Restored ${str(d.reference) || "a tender"} from the archive`;

    default:
      return e.action.replace(/_/g, " ");
  }
}
