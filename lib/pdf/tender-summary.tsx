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
//
//  Step 7.4: colours, footer, status pill, tables and the deadline
//  rule moved to lib/pdf/shared.tsx (shared with the list PDF).
// =====================================================================

import "server-only";
import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { formatDate, formatDateTime, formatDay } from "@/lib/dates";
import { formatMoney, lostReasonLabel, STATUS_LABELS } from "@/lib/tenders";
import { PRIORITY_LABELS } from "@/lib/tender-input";
import { CATEGORY_LABELS } from "@/lib/documents";
import type { PackPerson, TenderPack } from "@/lib/tender-pack-data";
import { pdfFontFamily } from "@/lib/pdf/fonts";
// Colours, footer, tables, deadline rule: shared with the other PDFs (Step 7.4)
import {
  base, C, Cell, DeadlineNote, deadlineNote, PageFooter, renderPdf, StatusPill, TableHead, type Column,
} from "@/lib/pdf/shared";

// Kept here so the route (app/api/export/tenders/[id]/pdf) needn't change
export { pdfResponse } from "@/lib/pdf/shared";

// ---------------------------------------------------------------------
// Styles used only by this PDF (the shared ones are in lib/pdf/shared)
// ---------------------------------------------------------------------
const s = {
  ...base,
  ...StyleSheet.create({
    // Title block
    ref: { marginTop: 8, fontSize: 9, color: C.muted },
    title: { marginTop: 2, fontSize: 18, fontWeight: 600, lineHeight: 1.25 },
    statusRow: { marginTop: 8, flexDirection: "row", alignItems: "center", gap: 8 },

    // Four key facts in a bordered strip
    facts: { marginTop: 16, flexDirection: "row", borderWidth: 0.75, borderColor: C.border, borderRadius: 4 },
    fact: { flex: 1, padding: 8 },
    factDivider: { borderLeftWidth: 0.75, borderLeftColor: C.border },
    factLabel: { fontSize: 7.5, color: C.muted },
    factValue: { marginTop: 2, fontWeight: 600 },

    // Sections
    section: { marginTop: 18 },
    h2: { fontSize: 11, fontWeight: 600, marginBottom: 6 },
    h2Note: { fontSize: 8.5, fontWeight: 400, color: C.muted },
    dlRow: { flexDirection: "row", paddingVertical: 2 },
    dt: { width: 90, color: C.muted },
    dd: { flex: 1 },
    outcomeBox: { padding: 10, borderRadius: 4, backgroundColor: C.muted_bg },
    paragraph: { maxWidth: 440 },
  }),
};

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
        <PageFooter exportedBy={exportedBy} exportedAt={exportedAt} />

        {/* ---- Title block ---- */}
        <Text style={s.kicker}>TENDER SUMMARY</Text>
        <Text style={s.ref}>{t.reference_no}</Text>
        <Text style={s.title}>{t.title}</Text>
        <View style={s.statusRow}>
          <StatusPill status={t.status} />
          <Text style={{ color: C.muted }}>{t.client_name}</Text>
        </View>

        {/* ---- Key facts ---- */}
        <View style={s.facts} wrap={false}>
          <View style={s.fact}>
            <Text style={s.factLabel}>Deadline</Text>
            <Text style={s.factValue}>{t.submission_deadline ? formatDateTime(t.submission_deadline) : "No deadline"}</Text>
            <DeadlineNote note={note} />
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
  return renderPdf(<TenderSummary {...props} fontFamily={pdfFontFamily()} />);
}
