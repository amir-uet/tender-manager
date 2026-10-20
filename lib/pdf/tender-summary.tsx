// =====================================================================
//  lib/pdf/tender-summary.tsx              *** SERVER ONLY ***  Step 7.3
//  The one-tender PDF summary (A4), built with @react-pdf/renderer.
//  Layout is written like a web page (boxes, rows, text) and react-pdf
//  turns it into pages, breaking long tables onto new pages by itself.
//
//  Page 1 starts with:
//    TENDER SUMMARY
//    TND-2026-001
//    ERP Implementation for Logistics Firm         (title)
//    [Lost]  Nordic Freight AB
//    ┌ Deadline ┬ Estimated value ┬ Owner ┬ Priority ┐
//  then Details · Outcome (won/lost) · Description · Tasks ·
//  Documents · Status history.
//
//  Every page: a footer with "Internal", who exported it and when,
//  and "Page 2 of 3"; from page 2 on, a small header with the
//  reference and title.
//
//  Same data as the Excel pack (lib/tender-pack-data.ts), so both
//  exports always agree. Same colour rule as the app: calm greens for
//  statuses, red / amber ONLY for urgency (overdue, due soon).
// =====================================================================

import "server-only";
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { Style } from "@react-pdf/types";
import { calendarDaysUntil, formatDate, formatDateTime, formatDay } from "@/lib/dates";
import { formatMoney, isOpenStatus, lostReasonLabel, STATUS_LABELS, type TenderStatus } from "@/lib/tenders";
import { PRIORITY_LABELS } from "@/lib/tender-input";
import { CATEGORY_LABELS } from "@/lib/documents";
import type { PackPerson, TenderPack } from "@/lib/tender-pack-data";
import { pdfFontFamily } from "@/lib/pdf/fonts";

// ---------------------------------------------------------------------
// Colours (the app's light theme, app/globals.css)
// ---------------------------------------------------------------------
const C = {
  text: "#17201D",
  muted: "#5A6964",
  primary: "#1C5D4E",
  onPrimary: "#F3FAF7",
  secondary: "#E8EFEC",
  muted_bg: "#EEF2F0",
  border: "#DCE3E0",
  // Urgency only (same as the deadline badge in the app)
  red: "#B91C1C",
  redBg: "#FEF2F2",
  amber: "#92400E",
  amberBg: "#FFFBEB",
};

// Status pill look per status (mirrors components/tenders/status-badge.tsx)
const STATUS_PILL: Record<TenderStatus, Style> = {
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
// Styles (sizes in points; 72 pt = 1 inch)
// ---------------------------------------------------------------------
const s = StyleSheet.create({
  page: { paddingTop: 48, paddingBottom: 60, paddingHorizontal: 44, fontSize: 9.5, lineHeight: 1.4, color: C.text },

  // Running header (page 2+) and footer (every page), in the margins.
  // The footer is placed from the TOP of the A4 page (842 pt tall):
  // react-pdf drops "Page X of Y" text placed with "bottom".
  runningHeader: { position: "absolute", top: 22, left: 44, right: 44, fontSize: 8, color: C.muted },
  footer: {
    position: "absolute", top: 798, left: 44, right: 44,
    flexDirection: "row", justifyContent: "space-between",
    paddingTop: 6, borderTopWidth: 0.75, borderTopColor: C.border, fontSize: 7.5, color: C.muted,
  },

  // Title block
  kicker: { fontSize: 7.5, fontWeight: 600, letterSpacing: 1.2, color: C.primary },
  ref: { marginTop: 8, fontSize: 9, color: C.muted },
  title: { marginTop: 2, fontSize: 18, fontWeight: 600, lineHeight: 1.25 },
  statusRow: { marginTop: 8, flexDirection: "row", alignItems: "center", gap: 8 },
  pill: { paddingHorizontal: 6, paddingVertical: 1.5, borderRadius: 3, fontSize: 8, fontWeight: 600 },

  // Four key facts in a bordered strip
  facts: { marginTop: 16, flexDirection: "row", borderWidth: 0.75, borderColor: C.border, borderRadius: 4 },
  fact: { flex: 1, padding: 8 },
  factDivider: { borderLeftWidth: 0.75, borderLeftColor: C.border },
  factLabel: { fontSize: 7.5, color: C.muted },
  factValue: { marginTop: 2, fontWeight: 600 },
  factNote: { marginTop: 3, alignSelf: "flex-start", paddingHorizontal: 4, paddingVertical: 1, borderRadius: 2, fontSize: 7.5, fontWeight: 600 },

  // Sections
  section: { marginTop: 18 },
  h2: { fontSize: 11, fontWeight: 600, marginBottom: 6 },
  h2Note: { fontSize: 8.5, fontWeight: 400, color: C.muted },
  dlRow: { flexDirection: "row", paddingVertical: 2 },
  dt: { width: 90, color: C.muted },
  dd: { flex: 1 },
  outcomeBox: { padding: 10, borderRadius: 4, backgroundColor: C.muted_bg },
  paragraph: { maxWidth: 440 },
  empty: { color: C.muted },

  // Tables
  tableHead: { flexDirection: "row", paddingBottom: 4, borderBottomWidth: 0.75, borderBottomColor: C.text },
  th: { fontSize: 7.5, fontWeight: 600, color: C.muted },
  tr: { flexDirection: "row", paddingVertical: 5, borderBottomWidth: 0.5, borderBottomColor: C.border },
  cellPad: { paddingRight: 8 },
  small: { fontSize: 8, color: C.muted },
  strong: { fontWeight: 600 },
});

// ---------------------------------------------------------------------
// Small pieces
// ---------------------------------------------------------------------
const nameOf = (p: PackPerson) => p?.name ?? null;

// Section heading, with an optional grey note after it
function H2({ children, note }: { children: string; note?: string }) {
  return (
    <Text style={s.h2}>
      {children}
      {note ? <Text style={s.h2Note}>{`   ${note}`}</Text> : null}
    </Text>
  );
}

// Label / value row; skipped when there's no value
function Row({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <View style={s.dlRow} wrap={false}>
      <Text style={s.dt}>{label}</Text>
      <Text style={s.dd}>{value}</Text>
    </View>
  );
}

// A table: column widths as fractions (they add up to 1)
type Column = { title: string; width: number };
function TableHead({ columns }: { columns: Column[] }) {
  return (
    <View style={s.tableHead}>
      {columns.map((c) => (
        <Text key={c.title} style={[s.th, s.cellPad, { width: `${c.width * 100}%` }]}>
          {c.title}
        </Text>
      ))}
    </View>
  );
}
function Cell({ width, children }: { width: number; children: React.ReactNode }) {
  return <View style={[s.cellPad, { width: `${width * 100}%` }]}>{children}</View>;
}

// A section with a table. The heading, the column titles and the FIRST
// row are kept together (wrap={false}), so a heading is never left on
// its own at the bottom of a page. Later rows flow onto new pages.
function TableSection({ title, note, columns, rows, empty }: {
  title: string;
  note?: string;
  columns: Column[];
  rows: React.ReactNode[]; // one <View style={s.tr}> per row
  empty: string;           // shown when there are no rows
}) {
  return (
    <View style={s.section}>
      <View wrap={false}>
        <H2 note={note}>{title}</H2>
        {rows.length === 0 ? (
          <Text style={s.empty}>{empty}</Text>
        ) : (
          <>
            <TableHead columns={columns} />
            {rows[0]}
          </>
        )}
      </View>
      {rows.slice(1)}
    </View>
  );
}

// Deadline urgency — the same rule as components/tenders/deadline.tsx:
// only OPEN tenders; overdue / ≤ 2 days → red, 3–7 days → amber.
function deadlineNote(deadline: string | null, status: TenderStatus, now: Date) {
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

// Cut very long text (task details) so one task can't fill a page
const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

// ---------------------------------------------------------------------
// The document
// ---------------------------------------------------------------------
type Props = {
  pack: TenderPack;
  exportedBy: string;  // "Amir Shahzad"
  exportedAt: string;  // "20 Oct 2026, 09:15 (Europe/Berlin)"
  today: string;       // company date "2026-10-20" (for overdue tasks)
  now: Date;
  fontFamily: string;
};

function TenderSummary({ pack, exportedBy, exportedAt, today, now, fontFamily }: Props) {
  const { tender: t, team, tasks, documents, history } = pack;
  const finished = t.status === "won" || t.status === "lost";
  const note = deadlineNote(t.submission_deadline, t.status, now);

  const isOverdue = (x: { status: string; due_date: string | null }) => x.status === "open" && !!x.due_date && x.due_date < today;
  const openCount = tasks.filter((x) => x.status === "open").length;
  const overdueCount = tasks.filter(isOverdue).length;
  const doneCount = tasks.length - openCount;
  const taskSummary = tasks.length
    ? [`${openCount} open`, overdueCount ? `${overdueCount} overdue` : null, `${doneCount} done`].filter(Boolean).join(" · ")
    : undefined;

  const teamText = team.map((m) => `${nameOf(m.person)}${m.role === "lead" ? " (lead)" : ""}`).join(", ");
  const created = `${formatDateTime(t.created_at)}${t.creator ? ` by ${t.creator.name}` : ""}`;

  return (
    <Document
      title={`${t.reference_no} — ${t.title}`}
      subject="Tender summary"
      author={exportedBy}
      creator="Tender Manager"
      producer="Tender Manager"
      language="en-GB"
    >
      <Page size="A4" style={[s.page, { fontFamily }]} wrap>
        {/* ---- Running header, from page 2 on ---- */}
        <Text
          style={s.runningHeader}
          fixed
          render={({ pageNumber }) => (pageNumber > 1 ? `${t.reference_no}  ·  ${t.title}` : "")}
        />

        {/* ---- Footer, every page ---- */}
        <View style={s.footer} fixed>
          <Text>{`Internal  ·  Exported by ${exportedBy}, ${exportedAt}`}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>

        {/* ---- Title block ---- */}
        <Text style={s.kicker}>TENDER SUMMARY</Text>
        <Text style={s.ref}>{t.reference_no}</Text>
        <Text style={s.title}>{t.title}</Text>
        <View style={s.statusRow}>
          <Text style={[s.pill, STATUS_PILL[t.status]]}>{STATUS_LABELS[t.status] ?? t.status}</Text>
          <Text style={{ color: C.muted }}>{t.client_name}</Text>
        </View>

        {/* ---- Key facts ---- */}
        <View style={s.facts} wrap={false}>
          <View style={s.fact}>
            <Text style={s.factLabel}>Deadline</Text>
            <Text style={s.factValue}>{t.submission_deadline ? formatDateTime(t.submission_deadline) : "No deadline"}</Text>
            {note && note.tone !== "normal" && (
              <Text
                style={[
                  s.factNote,
                  note.tone === "urgent" ? { color: C.red, backgroundColor: C.redBg } : { color: C.amber, backgroundColor: C.amberBg },
                ]}
              >
                {note.label}
              </Text>
            )}
            {note && note.tone === "normal" && <Text style={[s.small, { marginTop: 3 }]}>{note.label}</Text>}
          </View>
          <View style={[s.fact, s.factDivider]}>
            <Text style={s.factLabel}>Estimated value</Text>
            <Text style={s.factValue}>{formatMoney(t.estimated_value, t.currency) ?? "Not set"}</Text>
          </View>
          <View style={[s.fact, s.factDivider]}>
            <Text style={s.factLabel}>Owner</Text>
            <Text style={s.factValue}>{nameOf(t.owner) ?? "Unassigned"}</Text>
          </View>
          <View style={[s.fact, s.factDivider]}>
            <Text style={s.factLabel}>Priority</Text>
            <Text style={s.factValue}>{PRIORITY_LABELS[t.priority] ?? t.priority}</Text>
          </View>
        </View>

        {/* ---- Details (short: always kept on one page) ---- */}
        <View style={s.section} wrap={false}>
          <H2>Details</H2>
          <Row label="Client" value={t.client_name} />
          <Row label="Category" value={t.category} />
          <Row label="Team" value={teamText || "Owner only"} />
          <Row label="Created" value={created} />
          <Row label="Last updated" value={formatDateTime(t.updated_at)} />
          <Row label="Comments" value={pack.commentCount ? `${pack.commentCount} (not included in this summary)` : null} />
        </View>

        {/* ---- Outcome (won / lost only) ---- */}
        {finished && (
          <View style={s.section} wrap={false}>
            <H2>Outcome</H2>
            <View style={s.outcomeBox}>
              <Row label="Result" value={t.status === "won" ? "Won" : "Lost"} />
              <Row label="Decided on" value={t.outcome_date ? formatDay(t.outcome_date) : null} />
              <Row label="Reason" value={t.status === "lost" ? lostReasonLabel(t.outcome_reason) : null} />
              <Row label="Note" value={t.outcome_note} />
            </View>
          </View>
        )}

        {/* ---- Description ----
            A short one is kept together with its heading; a long one
            (up to 5,000 characters) may continue on the next page. */}
        <View style={s.section} wrap={(t.description?.length ?? 0) > 1200}>
          <H2>Description</H2>
          {t.description ? (
            <Text style={s.paragraph}>{t.description}</Text>
          ) : (
            <Text style={s.empty}>No description.</Text>
          )}
        </View>

        {/* ---- Tasks ---- */}
        <TableSection
          title="Tasks"
          note={taskSummary}
          empty="No tasks."
          columns={[
            { title: "TASK", width: 0.5 },
            { title: "ASSIGNED TO", width: 0.2 },
            { title: "DUE", width: 0.15 },
            { title: "STATUS", width: 0.15 },
          ]}
          rows={tasks.map((x, i) => (
            <View key={i} style={s.tr} wrap={false}>
              <Cell width={0.5}>
                <Text style={x.status === "done" ? { color: C.muted } : undefined}>{x.title}</Text>
                {x.description ? <Text style={[s.small, { marginTop: 1 }]}>{clip(x.description, 280)}</Text> : null}
              </Cell>
              <Cell width={0.2}>
                <Text>{nameOf(x.assignee) ?? "—"}</Text>
              </Cell>
              <Cell width={0.15}>
                <Text>{x.due_date ? formatDay(x.due_date) : "—"}</Text>
              </Cell>
              <Cell width={0.15}>
                {isOverdue(x) ? (
                  // Red = urgency, and the word says it too (colour is never the only signal)
                  <Text style={{ color: C.red, fontWeight: 600 }}>Overdue</Text>
                ) : x.status === "done" ? (
                  <>
                    <Text>Done</Text>
                    {x.completed_at ? <Text style={s.small}>{formatDate(x.completed_at)}</Text> : null}
                  </>
                ) : (
                  <Text>Open</Text>
                )}
              </Cell>
            </View>
          ))}
        />

        {/* ---- Documents (current version of each) ---- */}
        <TableSection
          title="Documents"
          note={documents.length ? `${documents.length} ${documents.length === 1 ? "document" : "documents"}` : undefined}
          empty="No documents."
          columns={[
            { title: "DOCUMENT", width: 0.42 },
            { title: "SECTION", width: 0.18 },
            { title: "VERSION", width: 0.1 },
            { title: "LAST UPLOAD", width: 0.3 },
          ]}
          rows={documents.map((d, i) => (
            <View key={i} style={s.tr} wrap={false}>
              <Cell width={0.42}>
                <Text>{d.name}</Text>
                {d.current ? <Text style={s.small}>{d.current.file_name}</Text> : null}
              </Cell>
              <Cell width={0.18}>
                <Text>{CATEGORY_LABELS[d.category] ?? d.category}</Text>
              </Cell>
              <Cell width={0.1}>
                <Text>{d.current ? `v${d.current.version_no}` : "—"}</Text>
              </Cell>
              <Cell width={0.3}>
                {d.current ? (
                  <>
                    <Text>{formatDateTime(d.current.uploaded_at)}</Text>
                    {d.current.uploader ? <Text style={s.small}>{d.current.uploader.name}</Text> : null}
                  </>
                ) : (
                  <Text>—</Text>
                )}
              </Cell>
            </View>
          ))}
        />

        {/* ---- Status history (oldest first: the tender's story) ---- */}
        <TableSection
          title="Status history"
          empty="No status changes recorded."
          columns={[
            { title: "WHEN", width: 0.22 },
            { title: "STATUS", width: 0.22 },
            { title: "CHANGED BY", width: 0.2 },
            { title: "NOTE", width: 0.36 },
          ]}
          rows={history.map((h, i) => (
            <View key={i} style={s.tr} wrap={false}>
              <Cell width={0.22}>
                <Text>{formatDateTime(h.changed_at)}</Text>
              </Cell>
              <Cell width={0.22}>
                <Text style={s.strong}>{STATUS_LABELS[h.to_status] ?? h.to_status}</Text>
                <Text style={s.small}>
                  {h.from_status ? `from ${STATUS_LABELS[h.from_status] ?? h.from_status}` : "tender created"}
                </Text>
              </Cell>
              <Cell width={0.2}>
                <Text>{nameOf(h.changed_by) ?? "—"}</Text>
              </Cell>
              <Cell width={0.36}>
                <Text>{h.note ?? ""}</Text>
              </Cell>
            </View>
          ))}
        />
      </Page>
    </Document>
  );
}

// ---------------------------------------------------------------------
// Build the PDF → bytes ready to send to the browser
// ---------------------------------------------------------------------
export async function renderTenderSummary(props: Omit<Props, "fontFamily">): Promise<Uint8Array> {
  const buffer = await renderToBuffer(<TenderSummary {...props} fontFamily={pdfFontFamily()} />);
  return new Uint8Array(buffer);
}

// Response headers: "inline" opens it in the browser's PDF viewer (to
// read, print or save); the file name is used when saving.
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
