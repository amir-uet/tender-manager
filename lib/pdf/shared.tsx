// =====================================================================
//  lib/pdf/shared.tsx                      *** SERVER ONLY ***  Step 7.4
//  Building blocks shared by every PDF export, so they all look the
//  same and follow the same rules:
//
//    C, STATUS_PILL   colours (the app's light theme)
//    base             page, footer, table and text styles
//    PageFooter       "Internal · Exported by … · Page 2 of 3"
//    StatusPill       a tender status, styled like the app's badge
//    TableHead, Cell  simple tables (column widths as fractions)
//    deadlineNote,    "3 days left" / "Overdue" — same rule as the
//    DeadlineNote     deadline badge in the app
//    renderPdf        layout → PDF bytes
//    pdfResponse      bytes → browser response (opens in the viewer)
//
//  Used by: lib/pdf/tender-summary.tsx (Step 7.3)
//           lib/pdf/tender-list.tsx    (Step 7.4)
// =====================================================================

import "server-only";
import { renderToBuffer, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { Style } from "@react-pdf/types";
import { calendarDaysUntil } from "@/lib/dates";
import { isOpenStatus, STATUS_LABELS, type TenderStatus } from "@/lib/tenders";

// ---------------------------------------------------------------------
// Colours (app/globals.css). Same rule as the app: calm greens for
// statuses; red and amber ONLY for urgency (overdue, due soon).
// ---------------------------------------------------------------------
export const C = {
  text: "#17201D",
  muted: "#5A6964",
  primary: "#1C5D4E",
  onPrimary: "#F3FAF7",
  secondary: "#E8EFEC",
  muted_bg: "#EEF2F0",
  border: "#DCE3E0",
  red: "#B91C1C",
  redBg: "#FEF2F2",
  amber: "#92400E",
  amberBg: "#FFFBEB",
};

// Status pill look per status (mirrors components/tenders/status-badge.tsx)
export const STATUS_PILL: Record<TenderStatus, Style> = {
  identified: { borderWidth: 0.75, borderColor: C.border, color: C.muted },
  qualifying: { borderWidth: 0.75, borderColor: C.border, color: C.text },
  in_progress: { backgroundColor: C.secondary, color: C.text },
  under_review: { backgroundColor: C.secondary, color: C.text },
  submitted: { backgroundColor: "#E1ECE8", color: C.primary },
  won: { backgroundColor: C.primary, color: C.onPrimary },
  lost: { backgroundColor: C.muted_bg, color: C.muted },
  cancelled: { borderWidth: 0.75, borderStyle: "dashed", borderColor: C.border, color: C.muted },
  no_bid: { borderWidth: 0.75, borderStyle: "dashed", borderColor: C.border, color: C.muted },
};

// ---------------------------------------------------------------------
// Page geometry (points; 72 pt = 1 inch). A4 = 595 × 842 pt.
// ---------------------------------------------------------------------
export type Orientation = "portrait" | "landscape";
export const MARGIN = 44;
const PAGE_HEIGHT: Record<Orientation, number> = { portrait: 841.89, landscape: 595.28 };

// ---------------------------------------------------------------------
// Shared styles
// ---------------------------------------------------------------------
export const base = StyleSheet.create({
  page: { paddingTop: 48, paddingBottom: 60, paddingHorizontal: MARGIN, fontSize: 9.5, lineHeight: 1.4, color: C.text },

  // Small line at the very top of page 2+ (reference, title...)
  runningHeader: { position: "absolute", top: 22, left: MARGIN, right: MARGIN, fontSize: 8, color: C.muted },
  footer: {
    position: "absolute", left: MARGIN, right: MARGIN,
    flexDirection: "row", justifyContent: "space-between",
    paddingTop: 6, borderTopWidth: 0.75, borderTopColor: C.border, fontSize: 7.5, color: C.muted,
  },

  kicker: { fontSize: 7.5, fontWeight: 600, letterSpacing: 1.2, color: C.primary },
  pill: { alignSelf: "flex-start", paddingHorizontal: 6, paddingVertical: 1.5, borderRadius: 3, fontSize: 8, fontWeight: 600 },
  urgency: { marginTop: 2, alignSelf: "flex-start", paddingHorizontal: 4, paddingVertical: 1, borderRadius: 2, fontSize: 7.5, fontWeight: 600 },

  tableHead: { flexDirection: "row", paddingBottom: 4, borderBottomWidth: 0.75, borderBottomColor: C.text },
  th: { fontSize: 7.5, fontWeight: 600, color: C.muted },
  tr: { flexDirection: "row", paddingVertical: 5, borderBottomWidth: 0.5, borderBottomColor: C.border },
  cellPad: { paddingRight: 8 },
  small: { fontSize: 8, color: C.muted },
  strong: { fontWeight: 600 },
  empty: { color: C.muted },
});

// ---------------------------------------------------------------------
// Footer on every page. Placed from the TOP of the page because
// react-pdf drops "Page X of Y" text that is placed with "bottom".
// ---------------------------------------------------------------------
export function PageFooter({ exportedBy, exportedAt, orientation = "portrait" }: {
  exportedBy: string;
  exportedAt: string;
  orientation?: Orientation;
}) {
  return (
    <View style={[base.footer, { top: PAGE_HEIGHT[orientation] - MARGIN }]} fixed>
      <Text>{`Internal  ·  Exported by ${exportedBy}, ${exportedAt}`}</Text>
      <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
    </View>
  );
}

export function StatusPill({ status }: { status: TenderStatus }) {
  return <Text style={[base.pill, STATUS_PILL[status]]}>{STATUS_LABELS[status] ?? status}</Text>;
}

// ---------------------------------------------------------------------
// Tables: column widths are fractions of the row (they add up to 1)
// ---------------------------------------------------------------------
export type Column = { title: string; width: number; align?: "right" };

export function TableHead({ columns }: { columns: Column[] }) {
  return (
    <View style={base.tableHead}>
      {columns.map((c) => (
        <Text key={c.title} style={[base.th, base.cellPad, { width: `${c.width * 100}%`, textAlign: c.align ?? "left" }]}>
          {c.title}
        </Text>
      ))}
    </View>
  );
}

export function Cell({ width, align, children }: { width: number; align?: "right"; children: React.ReactNode }) {
  return (
    <View style={[base.cellPad, { width: `${width * 100}%`, alignItems: align === "right" ? "flex-end" : "flex-start" }]}>
      {children}
    </View>
  );
}

// ---------------------------------------------------------------------
// Deadline urgency — the same rule as components/tenders/deadline.tsx:
// only OPEN tenders; overdue / ≤ 2 days → red, 3–7 days → amber,
// later → plain words. The words always say it too (never colour only).
// ---------------------------------------------------------------------
export type DeadlineNoteInfo = { label: string; tone: "urgent" | "soon" | "normal" };

export function deadlineNote(deadline: string | null, status: TenderStatus, now: Date): DeadlineNoteInfo | null {
  if (!deadline || !isOpenStatus(status)) return null;
  const date = new Date(deadline);
  const days = calendarDaysUntil(date, now);
  const isPast = date.getTime() < now.getTime();
  let label: string;
  if (isPast) label = days < 0 ? `${-days} ${-days === 1 ? "day" : "days"} overdue` : "Overdue";
  else if (days === 0) label = "Due today";
  else if (days === 1) label = "Due tomorrow";
  else label = `${days} days left`;
  const tone = isPast || days <= 2 ? "urgent" : days <= 7 ? "soon" : "normal";
  return { label, tone };
}

export function DeadlineNote({ note }: { note: DeadlineNoteInfo | null }) {
  if (!note) return null;
  if (note.tone === "normal") return <Text style={[base.small, { marginTop: 2 }]}>{note.label}</Text>;
  const colours = note.tone === "urgent" ? { color: C.red, backgroundColor: C.redBg } : { color: C.amber, backgroundColor: C.amberBg };
  return <Text style={[base.urgency, colours]}>{note.label}</Text>;
}

// ---------------------------------------------------------------------
// Layout → PDF bytes, and the response that sends them
// ---------------------------------------------------------------------
type PdfDocument = Parameters<typeof renderToBuffer>[0];

export async function renderPdf(document: PdfDocument): Promise<Uint8Array> {
  return new Uint8Array(await renderToBuffer(document));
}

// "inline" opens it in the browser's PDF viewer (to read, print or
// save); the file name is used when saving.
export function pdfResponse(bytes: Uint8Array, fileName: string): Response {
  return new Response(bytes as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${fileName.replace(/[^\w.-]+/g, "-")}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
