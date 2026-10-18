// =====================================================================
//  lib/tender-form-options.ts         (server code)
//  Loads the choices the tender form needs. Shared by the "New tender"
//  and "Edit tender" pages so both always offer the same options.
//    - owners             active admins / managers / members
//    - client + category  names already used (typing suggestions)
//    - currencies         list + the app's default currency
//    - next reference     TND-<year>-<next number>  (new tenders only)
// =====================================================================

import type { SupabaseClient } from "@supabase/supabase-js";
import { APP_TIMEZONE } from "@/lib/config";
import { CURRENCIES } from "@/lib/tender-input";

export type OwnerOption = { id: string; name: string };

export async function getTenderFormOptions(
  supabase: SupabaseClient,
  // People who must appear in the owner list even if they no longer
  // qualify (e.g. the current owner was deactivated, or the creator)
  alwaysInclude: OwnerOption[] = []
) {
  const [history, people, setting] = await Promise.all([
    supabase.from("tenders").select("client_name, category").order("created_at", { ascending: false }).limit(300),
    supabase
      .from("profiles")
      .select("id, full_name, email")
      .eq("is_active", true)
      .in("role", ["admin", "manager", "member"])
      .is("anonymised_at", null)
      .order("full_name"),
    supabase.from("app_settings").select("value").eq("key", "default_currency").maybeSingle(),
  ]);

  // Unique, non-empty, alphabetical
  const unique = (values: (string | null)[]) =>
    [...new Set(values.filter((v): v is string => !!v && v.trim() !== ""))].sort((a, b) => a.localeCompare(b));

  const owners: OwnerOption[] = (people.data ?? []).map((p) => ({
    id: p.id as string,
    name: (p.full_name as string) || (p.email as string),
  }));
  for (const person of alwaysInclude) {
    if (!owners.some((o) => o.id === person.id)) owners.unshift(person);
  }

  const defaultCurrency = typeof setting.data?.value === "string" ? setting.data.value : "EUR";

  return {
    owners,
    clientSuggestions: unique((history.data ?? []).map((r) => r.client_name as string)),
    categorySuggestions: unique((history.data ?? []).map((r) => r.category as string | null)),
    defaultCurrency,
    currencies: CURRENCIES.includes(defaultCurrency) ? CURRENCIES : [defaultCurrency, ...CURRENCIES],
  };
}

// "TND-2026-" + the next free number, e.g. TND-2026-007.
// Archived tenders count too: their numbers stay taken.
export async function getNextReference(supabase: SupabaseClient): Promise<string> {
  // Current year in the company time zone (matters around New Year)
  const year = new Intl.DateTimeFormat("en-CA", { timeZone: APP_TIMEZONE, year: "numeric" }).format(new Date());
  const prefix = `TND-${year}-`;

  const { data } = await supabase.from("tenders").select("reference_no").ilike("reference_no", `${prefix}%`);

  const highest = (data ?? [])
    .map((r) => Number.parseInt(String(r.reference_no).slice(prefix.length), 10))
    .filter(Number.isFinite)
    .reduce((max, n) => Math.max(max, n), 0);

  return `${prefix}${String(highest + 1).padStart(3, "0")}`;
}
