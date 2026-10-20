// =====================================================================
//  lib/pdf/tender-list.tsx                 *** SERVER ONLY ***  Step 7.4
//  The Tenders list as a PDF (A4 landscape) — exactly the tenders on
//  screen: same tab, search, filters and sort.
//
//  Page 1:
//    TENDER LIST
//    Open tenders                                  (the tab)
//    Search “rollout” · Owner: me · Priority: High (what was applied)
//    ┌ Tenders ┬ Estimated value ┬ Deadlines ┐      (summary strip)
//    REFERENCE  TENDER  STATUS  OWNER  DEADLINE  VALUE  PRIORITY
//    ...one row per tender...
//
//  Page 2+: the column titles repeat at the top, so every page can be
//  read on its own. Footer on every page (who, when, page X of Y).
// =====================================================================

import "server-only";
import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { calendarDaysUntil, formatDateTime, formatDay } from "@/lib/dates";
import { formatMoney, isOpenStatus, lostReasonLabel } from "@/lib/tenders";
import { PRIORITY_LABELS } from "@/lib/tender-input";
import type { TenderListExport } from "@/lib/tender-list-export";
import { pdfFontFamily } from "@/lib/pdf/fonts";
import {
  base, C, Cell, DeadlineNote, deadlineNote, MARGIN, PageFooter, renderPdf, StatusPill, TableHead, type Column,
} from "@/lib/pdf/shared";

// ---------------------------------------------------------------------
// Styles used only by this PDF
// ---------------------------------------------------------------------
const s = {
  ...base,
  ...StyleSheet.create({
    // Extra top space: on page 2+ the column titles repeat up there.
    // No custom lineHeight here (the font's normal line spacing): with
    // one, react-pdf draws only the first line of the repeated header.
    page: { ...base.page, paddingTop: 64, lineHeight: undefined },
    repeatHead: { position: "absolute", top: 22, left: MARGIN, right: MARGIN },
    repeatTitle: { fontSize: 8, color: C.muted, marginBottom: 6 },

    title: { marginTop: 6, fontSize: 18, fontWeight: 600, lineHeight: 1.25 },
    applied: { marginTop: 3, color: C.muted },

    summary: { marginTop: 12, marginBottom: 16, flexDirection: "row", borderWidth: 0.75, borderColor: C.border, borderRadius: 4 },
    summaryCell: { flex: 1, padding: 8 },
    summaryDivider: { borderLeftWidth: 0.75, borderLeftColor: C.border },
    summaryLabel: { fontSize: 7.5, color: C.muted },
    summaryValue: { marginTop: 2, fontWeight: 600 },

    note: { marginTop: 10, color: C.muted },
  }),
};

// Columns: fractions of the row width (they add up to 1)
const COLUMNS: Column[] = [
  { title: "REFERENCE", width: 0.11 },
  { title: "TENDER", width: 0.31 },
  { title: "STATUS", width: 0.11 },
  { title: "OWNER", width: 0.13 },
  { title: "DEADLINE", width: 0.15 },
  { title: "VALUE", width: 0.11, align: "right" },
  { title: "PRIORITY", width: 0.08 },
];
const W = Object.fromEntries(COLUMNS.map((c) => [c.title, c.width])) as Record<string, number>;

// ---------------------------------------------------------------------
// The document
// ---------------------------------------------------------------------
type Props = {
  list: TenderListExport;
  exportedBy: string;
  exportedAt: string;
  now: Date;
  maxRows: number;
  fontFamily: string;
};

function TenderListPdf({ list, exportedBy, exportedAt, now, maxRows, fontFamily }: Props) {
  const { tenders, viewLabel, q, filterLabels, truncated } = list;

  // What was applied, in words
  const applied = [q ? `Search “${q}”` : null, ...filterLabels].filter(Boolean).join("  ·  ") || "No search or filters";
  const heading = `${viewLabel} tenders`;

  // Estimated value per currency (values in different currencies are
  // never added together)
  const totals = new Map<string, number>();
  for (const t of tenders) {
    if (t.estimated_value !== null) totals.set(t.currency, (totals.get(t.currency) ?? 0) + Number(t.estimated_value));
  }
  const totalLines = [...totals.entries()].map(([cur, sum]) => formatMoney(sum, cur) ?? `${sum} ${cur}`);

  // Deadlines of the OPEN tenders listed: overdue, and due within 7 days
  // (submitted / won / lost deadlines no longer need attention)
  const openDeadlines = tenders
    .filter((t) => isOpenStatus(t.status) && t.submission_deadline)
    .map((t) => new Date(t.submission_deadline!));
  const overdue = openDeadlines.filter((d) => d < now).length;
  const soon = openDeadlines.filter((d) => d >= now && calendarDaysUntil(d, now) <= 7).length;
  const deadlineText = tenders.some((t) => isOpenStatus(t.status))
    ? [overdue ? `${overdue} overdue` : null, `${soon} due within 7 days`].filter(Boolean).join("  ·  ")
    : "No open tenders listed";

  return (
    <Document title={`Tender list — ${heading}`} subject="Tender list" author={exportedBy} creator="Tender Manager" producer="Tender Manager" language="en-GB">
      <Page size="A4" orientation="landscape" style={[s.page, { fontFamily }]} wrap>
        {/* ---- Page 2+: title line and column titles repeat at the top ---- */}
        <View
          style={s.repeatHead}
          fixed
          render={({ pageNumber }) =>
            pageNumber > 1 ? (
              <View>
                <Text style={s.repeatTitle}>{`Tender list  ·  ${heading}  ·  ${applied}`}</Text>
                <TableHead columns={COLUMNS} />
              </View>
            ) : null
          }
        />

        <PageFooter exportedBy={exportedBy} exportedAt={exportedAt} orientation="landscape" />

        {/* ---- Title block ---- */}
        <Text style={s.kicker}>TENDER LIST</Text>
        <Text style={s.title}>{heading}</Text>
        <Text style={s.applied}>{applied}</Text>

        {/* ---- Summary strip ---- */}
        <View style={s.summary} wrap={false}>
          <View style={s.summaryCell}>
            <Text style={s.summaryLabel}>Tenders</Text>
            <Text style={s.summaryValue}>{truncated ? `First ${maxRows}` : String(tenders.length)}</Text>
          </View>
          <View style={[s.summaryCell, s.summaryDivider]}>
            <Text style={s.summaryLabel}>Estimated value (total per currency)</Text>
            <Text style={s.summaryValue}>{totalLines.length ? totalLines.join("  ·  ") : "Not set"}</Text>
          </View>
          <View style={[s.summaryCell, s.summaryDivider]}>
            <Text style={s.summaryLabel}>Deadlines</Text>
            <Text style={s.summaryValue}>{deadlineText}</Text>
          </View>
        </View>

        {/* ---- The table ---- */}
        {tenders.length === 0 ? (
          <Text style={s.empty}>No tenders match this tab, search and filters.</Text>
        ) : (
          <>
            {/* Column titles + first row stay together */}
            <View wrap={false}>
              <TableHead columns={COLUMNS} />
              <TenderRow t={tenders[0]} now={now} />
            </View>
            {tenders.slice(1).map((t, i) => (
              <TenderRow key={i} t={t} now={now} />
            ))}
          </>
        )}

        {truncated && (
          <Text style={s.note}>
            {`Only the first ${maxRows} tenders are shown. Export to Excel for the full list, or narrow the filters.`}
          </Text>
        )}
      </Page>
    </Document>
  );
}

// One tender = one row (never split across two pages)
function TenderRow({ t, now }: { t: TenderListExport["tenders"][number]; now: Date }) {
  const owner = t.owner ? t.owner.full_name || t.owner.email : null;
  // Under the status: the result date, and the reason for lost tenders
  const outcome =
    t.status === "won" || t.status === "lost"
      ? [t.outcome_date ? formatDay(t.outcome_date) : null, t.status === "lost" ? lostReasonLabel(t.outcome_reason) : null]
          .filter(Boolean)
          .join(" · ")
      : null;

  return (
    <View style={s.tr} wrap={false}>
      <Cell width={W.REFERENCE}>
        <Text>{t.reference_no}</Text>
      </Cell>
      <Cell width={W.TENDER}>
        <Text style={s.strong}>{t.title}</Text>
        <Text style={s.small}>{t.client_name}</Text>
      </Cell>
      <Cell width={W.STATUS}>
        <StatusPill status={t.status} />
        {outcome ? <Text style={[s.small, { marginTop: 2 }]}>{outcome}</Text> : null}
      </Cell>
      <Cell width={W.OWNER}>
        <Text>{owner ?? "—"}</Text>
      </Cell>
      <Cell width={W.DEADLINE}>
        <Text style={isOpenStatus(t.status) ? undefined : { color: C.muted }}>
          {t.submission_deadline ? formatDateTime(t.submission_deadline) : "—"}
        </Text>
        <DeadlineNote note={deadlineNote(t.submission_deadline, t.status, now)} />
      </Cell>
      <Cell width={W.VALUE} align="right">
        <Text>{formatMoney(t.estimated_value, t.currency) ?? "—"}</Text>
      </Cell>
      <Cell width={W.PRIORITY}>
        <Text>{PRIORITY_LABELS[t.priority] ?? t.priority}</Text>
      </Cell>
    </View>
  );
}

// ---------------------------------------------------------------------
// Build the PDF → bytes
// ---------------------------------------------------------------------
export async function renderTenderList(props: Omit<Props, "fontFamily">): Promise<Uint8Array> {
  return renderPdf(<TenderListPdf {...props} fontFamily={pdfFontFamily()} />);
}
