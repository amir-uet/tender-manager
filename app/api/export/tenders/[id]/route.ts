// =====================================================================
//  app/api/export/tenders/[id]/route.ts                       Step 7.2
//    /api/export/tenders/<tender id>  →  TND-2026-001-2026-10-20.xlsx
//
//  The "tender pack": everything about ONE tender in one Excel file,
//  e.g. to archive with the bid or send to management.
//
//    Overview        key facts, outcome, progress, description
//    Tasks           every task: status, overdue, assignee, due date
//    Documents       every document with its CURRENT version
//    Versions        every version ever uploaded (the full history)
//    Status history  each status change: when, who, and the note
//
//  Reads with the signed-in person's permissions (RLS) — viewers can
//  export too, but only what they can already see. Archived or unknown
//  tenders → 404, like the tender page.
//  Step 8.3: each download is recorded in the audit log.
// =====================================================================

import { NextResponse, type NextRequest } from "next/server";
import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { APP_TIMEZONE } from "@/lib/config";
import { todayIso } from "@/lib/dates";
import { PRIORITY_LABELS } from "@/lib/tender-input";
import { lostReasonLabel, STATUS_LABELS } from "@/lib/tenders";
import { CATEGORY_LABELS, formatBytes } from "@/lib/documents";
import { loadTenderPack, type PackPerson } from "@/lib/tender-pack-data";
import { audit } from "@/lib/audit";
import {
  buildWorkbook, companyNowText, companyToday, count, dateOnly, dateTime, detailsSheet,
  header, longText, money, text, version, xlsxResponse, type Cell,
} from "@/lib/excel";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: Params) {
  const me = await getCurrentProfile();
  if (!me || !me.is_active) return NextResponse.redirect(new URL("/login", request.url));

  const { id } = await params;
  const supabase = await createClient();
  const pack = await loadTenderPack(supabase, id);
  if (!pack) return new NextResponse("Tender not found.", { status: 404 });

  const { tender: t, team, tasks, documents, history } = pack;
  const now = new Date();
  const today = todayIso(now); // company time zone, "2026-10-20"
  const name = (p: PackPerson) => p?.name ?? null;

  // A task is overdue when it's still open and its due date has passed
  const isOverdue = (task: { status: string; due_date: string | null }) =>
    task.status === "open" && !!task.due_date && task.due_date < today;
  const openTasks = tasks.filter((x) => x.status === "open").length;
  const overdueTasks = tasks.filter(isOverdue).length;
  const finished = t.status === "won" || t.status === "lost";

  // ---- Sheet 1: Overview ----
  const overview = detailsSheet("Overview", `${t.reference_no} — ${t.title}`, [
    {
      heading: "Tender",
      rows: [
        ["Reference", t.reference_no],
        ["Title", t.title],
        ["Client", t.client_name],
        ["Status", STATUS_LABELS[t.status] ?? t.status],
        ["Priority", PRIORITY_LABELS[t.priority] ?? t.priority],
        ["Category", t.category],
        ["Owner", name(t.owner) ?? "Unassigned"],
        ["Team", team.map((m) => `${name(m.person)}${m.role === "lead" ? " (lead)" : ""}`).join(", ")],
        ["Deadline", dateTime(t.submission_deadline)],
        ["Estimated value", money(t.estimated_value)],
        ["Currency", t.currency],
        ["Description", t.description], // wraps inside its cell
      ],
    },
    // Only once the result is known
    ...(finished
      ? [{
          heading: "Outcome",
          rows: [
            ["Result", t.status === "won" ? "Won" : "Lost"],
            ["Decided on", dateOnly(t.outcome_date)],
            ["Reason", t.status === "lost" ? lostReasonLabel(t.outcome_reason) : null],
            ["Note", t.outcome_note],
          ] as [string, string | Cell | null][],
        }]
      : []),
    {
      heading: "Progress",
      rows: [
        ["Open tasks", count(openTasks)],
        ["Overdue tasks", count(overdueTasks)],
        ["Completed tasks", count(tasks.length - openTasks)],
        ["Documents", count(documents.length)],
        ["Comments", count(pack.commentCount)],
      ],
    },
    {
      heading: "Record",
      rows: [
        ["Created", dateTime(t.created_at)],
        ["Created by", name(t.creator)],
        ["Last updated", dateTime(t.updated_at)],
      ],
    },
    {
      heading: "This export",
      rows: [
        ["Exported by", `${me.full_name || me.email} (${me.email})`],
        ["Exported at", `${companyNowText(now)} (${APP_TIMEZONE})`],
        ["Notes", `Dates and times are in the company time zone (${APP_TIMEZONE}). Comments are not included — only how many there are.`],
      ],
    },
  ]);

  // ---- Sheet 2: Tasks ----
  const taskSheet = {
    name: "Tasks",
    landscape: true,
    widths: [40, 9, 9, 10, 20, 13, 18, 60],
    rows: [
      ["Task", "Status", "Overdue", "Priority", "Assigned to", "Due", "Completed", "Details"].map(header),
      ...tasks.map((x): Cell[] => [
        text(x.title),
        text(x.status === "done" ? "Done" : "Open"),
        text(isOverdue(x) ? "Yes" : null),
        text(PRIORITY_LABELS[x.priority] ?? x.priority),
        text(name(x.assignee)),
        dateOnly(x.due_date),
        dateTime(x.completed_at),
        longText(x.description),
      ]),
    ],
  };

  // ---- Sheet 3: Documents (current version of each) ----
  const documentSheet = {
    name: "Documents",
    landscape: true,
    widths: [18, 36, 9, 36, 10, 20, 18, 40],
    rows: [
      ["Section", "Document", "Version", "File name", "Size", "Uploaded by", "Uploaded", "Change note"].map(header),
      ...documents.map((d): Cell[] => [
        text(CATEGORY_LABELS[d.category] ?? d.category),
        text(d.name),
        version(d.current?.version_no),
        text(d.current?.file_name),
        text(d.current ? formatBytes(d.current.file_size) : null),
        text(name(d.current?.uploader ?? null)),
        dateTime(d.current?.uploaded_at),
        longText(d.current?.change_note),
      ]),
    ],
  };

  // ---- Sheet 4: Versions (every upload, newest first per document) ----
  const versionSheet = {
    name: "Versions",
    landscape: true,
    widths: [36, 9, 9, 36, 10, 20, 18, 40],
    rows: [
      ["Document", "Version", "Current", "File name", "Size", "Uploaded by", "Uploaded", "Change note"].map(header),
      ...documents.flatMap((d) =>
        d.versions.map((v): Cell[] => [
          text(d.name),
          version(v.version_no),
          text(v.is_current ? "Yes" : null),
          text(v.file_name),
          text(formatBytes(v.file_size)),
          text(name(v.uploader)),
          dateTime(v.uploaded_at),
          longText(v.change_note),
        ])
      ),
    ],
  };

  // ---- Sheet 5: Status history (oldest first: the tender's story) ----
  const historySheet = {
    name: "Status history",
    widths: [18, 14, 14, 20, 60],
    rows: [
      ["When", "From", "To", "Changed by", "Note"].map(header),
      ...history.map((h): Cell[] => [
        dateTime(h.changed_at),
        text(h.from_status ? (STATUS_LABELS[h.from_status] ?? h.from_status) : "(created)"),
        text(STATUS_LABELS[h.to_status] ?? h.to_status),
        text(name(h.changed_by)),
        longText(h.note),
      ]),
    ],
  };

  const bytes = await buildWorkbook([overview, taskSheet, documentSheet, versionSheet, historySheet]);
  // Audit log (Step 8.3): who downloaded what
  await audit("export_downloaded", { actorId: me.id, details: { what: "tender_pack_excel", reference: t.reference_no } });
  return xlsxResponse(bytes, `${t.reference_no}-${companyToday(now)}.xlsx`);
}
