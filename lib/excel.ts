// =====================================================================
//  lib/excel.ts                            *** SERVER ONLY ***  Step 7.1
//  Small helpers for building .xlsx files with "write-excel-file"
//  (MIT licence, 2 small packages, no known vulnerabilities).
//
//  Every export in the app looks the same:
//    • header row in bold on a light brand-green fill, frozen at the top
//    • filter arrows on the header row (Excel's AutoFilter)
//    • real date and number cells, so Excel can sort and add them up
//    • times shown in the COMPANY time zone (NEXT_PUBLIC_APP_TIMEZONE)
//
//  Step 7.2 adds: detailsSheet() (label / value rows in sections, for
//  the single-tender pack), version() cells ("v3"), printing fits every
//  sheet to one page wide (wide ones in landscape), and very long text
//  is capped at Excel's cell limit.
//
//  Safety: text is always written as text, never as a formula, so a
//  title like "=HYPERLINK(...)" can't run anything when opened.
// =====================================================================

import "server-only";
import type { Stream } from "node:stream";
import type { Blob } from "node:buffer";
import writeExcelFile, { type Feature as FeatureOf } from "write-excel-file/node";
import { getOrderOfSiblings, insertElementMarkupAccordingToOrderOfSiblings, getCellAddress } from "write-excel-file/utility";
import { APP_TIMEZONE } from "@/lib/config";

// One cell: a value plus optional look ("null" = empty cell)
export type Cell = {
  value: string | number | Date | null;
  type?: typeof String | typeof Number | typeof Date;
  format?: string;
  fontWeight?: "bold";
  fontSize?: number;
  columnSpan?: number;   // merge with the next N-1 cells (they must be null)
  textColor?: string;
  backgroundColor?: string;
  wrap?: boolean;
  align?: "left" | "center" | "right";
  alignVertical?: "top" | "center" | "bottom";
  bottomBorderStyle?: "thin";
  bottomBorderColor?: string;
} | null;

export type Sheet = {
  name: string;          // tab name (max 31 characters, Excel's limit)
  rows: Cell[][];        // first row = column headings
  widths: number[];      // column widths, in characters
  filter?: boolean;      // filter arrows + frozen header row (default: yes)
  landscape?: boolean;   // print sideways (wide tables)        Step 7.2
};

// What the Node.js build of write-excel-file works with (its own type,
// which the package doesn't export by name)
type Feature = FeatureOf<Stream | Buffer | Blob>;

// Number / date formats used across exports
export const FORMAT = {
  dateTime: "dd mmm yyyy hh:mm",
  date: "dd mmm yyyy",
  money: "#,##0",
  version: '"v"0', // the number 3 shows as "v3" but still sorts as a number
} as const;

// Excel can't hold more than 32,767 characters in one cell (the file
// would open with a repair warning), so longer text is cut there.
const MAX_CELL_TEXT = 32_767;

// ---------------------------------------------------------------------
// Cells
// ---------------------------------------------------------------------
const HEADER_STYLE = {
  fontWeight: "bold" as const,
  backgroundColor: "#E8EFEC", // brand light green
  textColor: "#17201D",
  bottomBorderStyle: "thin" as const,
  bottomBorderColor: "#C9D2CE",
  alignVertical: "center" as const,
};

export const header = (text: string): Cell => ({ value: text, type: String, ...HEADER_STYLE });

export const text = (value: string | null | undefined): Cell =>
  value === null || value === undefined || value === "" ? null : { value: String(value).slice(0, MAX_CELL_TEXT), type: String };

// Long text that should wrap inside its cell (descriptions, notes)
export const longText = (value: string | null | undefined): Cell => {
  const cell = text(value);
  return cell ? { ...cell, wrap: true, alignVertical: "top" } : null;
};

export const money = (value: number | null | undefined): Cell =>
  value === null || value === undefined ? null : { value: Number(value), type: Number, format: FORMAT.money };

// A plain whole number (counts)
export const count = (value: number): Cell => ({ value, type: Number, align: "left" });

// A document version: 3 → "v3"
export const version = (value: number | null | undefined): Cell =>
  value === null || value === undefined ? null : { value, type: Number, format: FORMAT.version, align: "left" };

// A timestamp (e.g. "2026-10-24T10:00:00+00:00") as a date + time cell
// showing the company's local time. Excel has no time zones, so the
// cell holds the local wall-clock time.
// Dates are left-aligned (like their column heading) so they never run
// into the text of the next column.
export function dateTime(iso: string | null | undefined): Cell {
  if (!iso) return null;
  return { value: companyWallClock(iso), type: Date, format: FORMAT.dateTime, align: "left" };
}

// A plain date ("2026-11-02") as a date cell
export function dateOnly(isoDate: string | null | undefined): Cell {
  if (!isoDate) return null;
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  return { value: new Date(Date.UTC(y, m - 1, d)), type: Date, format: FORMAT.date, align: "left" };
}

// The company's local date and time for an instant, as a Date whose
// UTC fields ARE those local values (that's what Excel will show)
function companyWallClock(iso: string): Date {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: APP_TIMEZONE,
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(iso))
      .map((p) => [p.type, p.value])
  );
  return new Date(Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second));
}

// "20 Oct 2026, 07:30" in the company time zone (for "Exported at")
export function companyNowText(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: APP_TIMEZONE, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  }).format(now);
}

// "2026-10-20" in the company time zone (for file names)
export function companyToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: APP_TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

// ---------------------------------------------------------------------
// "Details" sheet: a title, then label / value rows in sections
//
//   TND-2026-001 — ERP rollout                      (title, larger)
//
//   TENDER                                          (section heading)
//   Reference        TND-2026-001
//   Deadline         24 Oct 2026 12:00              (a real date cell)
//
// A value can be plain text or any cell (date, money, count...).
// Rows with an empty value are left out, so optional facts simply
// don't appear.                                              Step 7.2
// ---------------------------------------------------------------------
export type DetailValue = string | null | undefined | Cell;
export type DetailSection = { heading?: string; rows: [string, DetailValue][] };

const SECTION_STYLE = {
  type: String,
  fontWeight: "bold" as const,
  textColor: "#1C5D4E", // brand green
  bottomBorderStyle: "thin" as const,
  bottomBorderColor: "#C9D2CE",
};

export function detailsSheet(name: string, title: string, sections: DetailSection[]): Sheet {
  // The title spans both columns and wraps, so a long title stays on
  // the page instead of running off to the right
  const rows: Cell[][] = [
    [{ value: title, type: String, fontWeight: "bold", fontSize: 14, columnSpan: 2, wrap: true }, null],
    [null, null],
  ];

  for (const section of sections) {
    // Turn every value into a cell; drop rows that have nothing to show
    const filled = section.rows
      .map(([label, value]) => [label, typeof value === "string" ? longText(value) : (value ?? null)] as const)
      .filter(([, cell]) => cell !== null);
    if (filled.length === 0) continue;

    if (section.heading) {
      rows.push([
        { ...SECTION_STYLE, value: section.heading.toUpperCase() },
        { ...SECTION_STYLE, value: "" },
      ]);
    }
    for (const [label, cell] of filled) {
      rows.push([
        { value: label, type: String, textColor: "#5A6964", alignVertical: "top" },
        // Every value starts at the left, next to its label (numbers and
        // dates would otherwise sit at the far right of the wide column)
        { align: "left", alignVertical: "top", ...cell } as Cell,
      ]);
    }
    rows.push([null, null]); // a blank line between sections
  }

  return { name, filter: false, widths: [20, 75], rows };
}

// "About this export" sheet (Step 7.1): one section of label / value text
export function aboutSheet(title: string, lines: [string, string][]): Sheet {
  return detailsSheet("About", title, [{ rows: lines }]);
}

// ---------------------------------------------------------------------
// Two things write-excel-file has no option for, added to each sheet's
// XML at the place the file format requires:
//
//   1. Filter arrows (AutoFilter) on the header row:
//        <autoFilter ref="A1:M50"/>
//   2. Printing fits all columns on ONE page width (as many pages
//      tall as needed) — Excel's "Fit All Columns on One Page":  Step 7.2
//        <sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
//        <pageSetup paperSize="9" fitToWidth="1" fitToHeight="0"/>
//      (paperSize 9 = A4; fitToHeight 0 = "automatic")
// ---------------------------------------------------------------------
function sheetExtras(ranges: (string | null)[]): Feature {
  return {
    files: {
      transform: {
        "xl/worksheets/sheet{id}.xml": {
          transform: (xml: string, _options: unknown, { sheetIndex }: { sheetIndex: number }) => {
            const order = getOrderOfSiblings("xl/worksheets/sheet{id}.xml", "worksheet") ?? [];
            const insert = (markup: string) => {
              xml = insertElementMarkupAccordingToOrderOfSiblings(xml, markup, order, "worksheet");
            };

            // 1. Filter arrows (only sheets that asked for them)
            const ref = ranges[sheetIndex];
            if (ref) insert(`<autoFilter ref="${ref}"/>`);

            // 2. Fit to one page wide when printed (every sheet)
            insert(`<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>`);
            if (xml.includes("<pageSetup ")) {
              // Landscape sheets already have a <pageSetup .../>: add to it
              xml = xml.replace("<pageSetup ", `<pageSetup fitToWidth="1" fitToHeight="0" `);
            } else {
              insert(`<pageSetup paperSize="9" fitToWidth="1" fitToHeight="0"/>`);
            }
            return xml;
          },
        },
      },
    },
  } as unknown as Feature;
}

// ---------------------------------------------------------------------
// Build the file → bytes ready to send to the browser
// ---------------------------------------------------------------------
export async function buildWorkbook(sheets: Sheet[]): Promise<Uint8Array> {
  const ranges = sheets.map((s) => {
    const columns = s.rows[0]?.length ?? 0;
    if (s.filter === false || columns === 0) return null;
    // From the header (A1) to the last column of the last row
    return `A1:${getCellAddress(Math.max(s.rows.length - 1, 1), columns - 1)}`;
  });

  // Text starts at the TOP of each cell, so a row with a long wrapped
  // description still lines up with the short values next to it
  const topAligned = (rows: Cell[][]) =>
    rows.map((row) => row.map((cell) => (cell && !cell.alignVertical ? { ...cell, alignVertical: "top" as const } : cell)));

  const buffer = await writeExcelFile(
    sheets.map((s) => ({
      data: topAligned(s.rows) as never,
      sheet: s.name.slice(0, 31),
      columns: s.widths.map((width) => ({ width })),
      stickyRowsCount: s.filter === false ? undefined : 1,
      orientation: s.landscape ? ("landscape" as const) : undefined,
    })),
    { fontFamily: "Calibri", fontSize: 11, features: [sheetExtras(ranges)] }
  ).toBuffer();

  return new Uint8Array(buffer);
}

// Response headers for a download
export function xlsxResponse(bytes: Uint8Array, fileName: string): Response {
  return new Response(bytes as BodyInit, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fileName.replace(/[^\w.-]+/g, "-")}"`,
      "Cache-Control": "no-store",
    },
  });
}
