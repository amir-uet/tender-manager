// =====================================================================
//  lib/dates.ts
//  Date helpers that always use the company time zone (lib/config.ts).
//  Uses the built-in Intl API, so no extra packages.
//
//  STEP 2.2 ADDS: conversion between what a person types in a form
//  ("30 Oct 2026" + "12:00", meaning company time) and the exact moment
//  stored in the database (UTC). Handles summer/winter time changes.
//
//  STEP 3.1 ADDS: helpers for date-only values (task due dates):
//  todayIso() and daysFromToday().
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

// Today in the company time zone, as "YYYY-MM-DD" (for date inputs and
// for comparing with date-only columns such as tasks.due_date)
export function todayIso(now: Date = new Date()): string {
  return calendarDay(now);
}

// Days from today to a date-only value "YYYY-MM-DD" (company time zone).
//   tomorrow → 1, today → 0, two days ago → -2
export function daysFromToday(isoDate: string, now: Date = new Date()): number {
  const today = Date.parse(`${calendarDay(now)}T00:00:00Z`);
  const day = Date.parse(`${isoDate.slice(0, 10)}T00:00:00Z`);
  return Math.round((day - today) / 86_400_000);
}

// Date-only value "2026-10-30" → "30 Oct 2026".
// Formatted in UTC on purpose: a date-only value has no time, so it must
// never shift to the previous/next day because of a time zone.
export function formatDay(isoDate: string): string {
  return new Intl.DateTimeFormat(APP_LOCALE, {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${isoDate.slice(0, 10)}T00:00:00Z`));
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

// ---------------------------------------------------------------------
// Form ⇄ database conversion
// ---------------------------------------------------------------------

// The wall-clock reading in `timeZone` at a UTC moment, as if it were UTC.
// The difference to the real moment is the time zone's offset.
function wallClockAsUtcMs(utcMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(utcMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
}

// Form → database.
//   ("2026-10-30", "12:00") in Europe/Berlin → "2026-10-30T11:00:00.000Z"
// Returns null when no date is given.
export function zonedInputToUtcIso(
  date: string,
  time: string,
  timeZone: string = APP_TIMEZONE
): string | null {
  if (!date) return null;
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = (time || "12:00").split(":").map(Number);
  const wanted = Date.UTC(y, m - 1, d, hh, mm);

  // Guess the offset, then correct once more for summer/winter changes
  let utc = wanted - (wallClockAsUtcMs(wanted, timeZone) - wanted);
  utc = wanted - (wallClockAsUtcMs(utc, timeZone) - utc);
  return new Date(utc).toISOString();
}

// Database → form.
//   "2026-10-30T11:00:00Z" in Europe/Berlin → { date: "2026-10-30", time: "12:00" }
export function utcIsoToZonedInput(
  iso: string | null,
  timeZone: string = APP_TIMEZONE
): { date: string; time: string } {
  if (!iso) return { date: "", time: "" };
  const wall = new Date(wallClockAsUtcMs(Date.parse(iso), timeZone)).toISOString(); // "2026-10-30T12:00:00.000Z"
  return { date: wall.slice(0, 10), time: wall.slice(11, 16) };
}
