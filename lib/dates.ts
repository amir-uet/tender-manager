// =====================================================================
//  lib/dates.ts
//  Date helpers that always use the company time zone (lib/config.ts).
//  Uses the browser/Node built-in Intl API, so no extra packages.
// =====================================================================

import { APP_LOCALE, APP_TIMEZONE } from "@/lib/config";

// "2026-10-18" for a moment in time, as seen in the company time zone
function calendarDay(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

// Whole calendar days from today to the target date (company time zone).
//   tomorrow → 1, today → 0, yesterday → -1
export function calendarDaysUntil(target: Date, now: Date = new Date()): number {
  const today = Date.parse(`${calendarDay(now)}T00:00:00Z`);
  const day = Date.parse(`${calendarDay(target)}T00:00:00Z`);
  return Math.round((day - today) / 86_400_000);
}

// "18 Oct 2026"
export function formatDate(date: Date | string): string {
  return new Intl.DateTimeFormat(APP_LOCALE, {
    timeZone: APP_TIMEZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(date));
}

// "18 Oct 2026, 17:00"
export function formatDateTime(date: Date | string): string {
  return new Intl.DateTimeFormat(APP_LOCALE, {
    timeZone: APP_TIMEZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(date));
}
