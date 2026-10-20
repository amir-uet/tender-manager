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
  filter?: boolean;      // filter arrows on the header row (default: yes)
};

// What the Node.js build of write-excel-file works with (its own type,
// which the package doesn't export by name)
type Feature = FeatureOf<Stream | Buffer | Blob>;

// Number / date formats used across exports
export const FORMAT = {
  dateTime: "dd mmm yyyy hh:mm",
  date: "dd mmm yyyy",
  money: "#,##0",
} as const;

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
  value === null || value === undefined || value === "" ? null : { value: String(value), type: String };

export const money = (value: number | null | undefined): Cell =>
  value === null || value === undefined ? null : { value: Number(value), type: Number, format: FORMAT.money };

// A timestamp (e.g. "2026-10-24T10:00:00+00:00") as a date + time cell
// showing the company's local time. Excel has no time zones, so the
// cell holds the local wall-clock time.
export function dateTime(iso: string | null | undefined): Cell {
  if (!iso) return null;
  return { value: companyWallClock(iso), type: Date, format: FORMAT.dateTime };
}

// A plain date ("2026-11-02") as a date cell
export function dateOnly(isoDate: string | null | undefined): Cell {
  if (!isoDate) return null;
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  return { value: new Date(Date.UTC(y, m - 1, d)), type: Date, format: FORMAT.date };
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
// "About this export" sheet: label / value pairs
// ---------------------------------------------------------------------
export function aboutSheet(title: string, lines: [string, string][]): Sheet {
  return {
    name: "About",
    filter: false,
    widths: [22, 80],
    rows: [
      [{ value: title, type: String, fontWeight: "bold" }, null],
      [null, null],
      ...lines.map(([label, value]): Cell[] => [
        { value: label, type: String, textColor: "#5A6964" },
        { value, type: String, wrap: true, alignVertical: "top" },
      ]),
    ],
  };
}

// ---------------------------------------------------------------------
// Filter arrows (AutoFilter) on each sheet's header row.
// write-excel-file has no built-in option, so this small "feature"
// adds Excel's standard <autoFilter ref="A1:M50"/> element to the sheet
// at the place the file format requires.
// ---------------------------------------------------------------------
function autoFilter(ranges: (string | null)[]): Feature {
  return {
    files: {
      transform: {
        "xl/worksheets/sheet{id}.xml": {
          transform: (xml: string, _options: unknown, { sheetIndex }: { sheetIndex: number }) => {
            const ref = ranges[sheetIndex];
            if (!ref) return xml;
            return insertElementMarkupAccordingToOrderOfSiblings(
              xml,
              `<autoFilter ref="${ref}"/>`,
              getOrderOfSiblings("xl/worksheets/sheet{id}.xml", "worksheet") ?? [],
              "worksheet"
            );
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

  const buffer = await writeExcelFile(
    sheets.map((s) => ({
      data: s.rows as never,
      sheet: s.name.slice(0, 31),
      columns: s.widths.map((width) => ({ width })),
      stickyRowsCount: s.filter === false ? undefined : 1,
    })),
    { fontFamily: "Calibri", fontSize: 11, features: [autoFilter(ranges)] }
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
