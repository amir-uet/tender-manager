// =====================================================================
//  lib/retention.ts                                           Step 8.2
//  Shared facts about the retention rule (used by the Settings page,
//  its actions and the daily job). The rule itself lives in the
//  database: supabase/migrations/0004_retention.sql.
// =====================================================================

// The app_settings row that holds the number of years
export const RETENTION_KEY = "retention_years_closed_tenders";

// Allowed range on the Settings page (0 = never archive automatically)
export const MAX_RETENTION_YEARS = 50;
export const DEFAULT_RETENTION_YEARS = 5;

// The settings value (stored as JSON: 5 or "5") → whole years
export function parseRetentionYears(value: unknown): number {
  const n = typeof value === "number" ? value : Number.parseInt(String(value ?? ""), 10);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : DEFAULT_RETENTION_YEARS;
}
