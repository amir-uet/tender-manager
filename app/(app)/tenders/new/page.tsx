// =====================================================================
//  app/(app)/tenders/new/page.tsx       URL: /tenders/new
//  "New tender" page. Viewers are sent back (they can't create).
//
//  Prepares everything the form needs, in parallel:
//    - next reference number for this year   (TND-2026-007)
//    - existing client names and categories  (typing suggestions)
//    - people who can own a tender           (owner dropdown)
//    - the default currency                  (app_settings)
// =====================================================================

import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/layout/page-header";
import { TenderForm } from "@/components/tenders/tender-form";
import { APP_TIMEZONE } from "@/lib/config";
import { CURRENCIES } from "@/lib/tender-input";

export const metadata: Metadata = { title: "New tender" };

// "TND-2026-" + the next free number, e.g. TND-2026-007
function nextReference(existing: string[], year: string): string {
  const prefix = `TND-${year}-`;
  const highest = existing
    .filter((r) => r.startsWith(prefix))
    .map((r) => Number.parseInt(r.slice(prefix.length), 10))
    .filter(Number.isFinite)
    .reduce((max, n) => Math.max(max, n), 0);
  return `${prefix}${String(highest + 1).padStart(3, "0")}`;
}

export default async function NewTenderPage() {
  const me = await requireRole(["admin", "manager", "member"]);
  const supabase = await createClient();

  // Current year in the company time zone (matters around New Year)
  const year = new Intl.DateTimeFormat("en-CA", { timeZone: APP_TIMEZONE, year: "numeric" }).format(new Date());

  const [refs, history, people, setting] = await Promise.all([
    // includes archived tenders: their numbers are still taken
    supabase.from("tenders").select("reference_no").ilike("reference_no", `TND-${year}-%`),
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

  const referenceNo = nextReference((refs.data ?? []).map((r) => r.reference_no as string), year);

  // Unique, non-empty suggestions
  const unique = (values: (string | null)[]) =>
    [...new Set(values.filter((v): v is string => !!v && v.trim() !== ""))].sort((a, b) => a.localeCompare(b));
  const clientSuggestions = unique((history.data ?? []).map((r) => r.client_name));
  const categorySuggestions = unique((history.data ?? []).map((r) => r.category));

  const owners = (people.data ?? []).map((p) => ({ id: p.id as string, name: (p.full_name as string) || (p.email as string) }));
  // Make sure the creator is always in the list
  if (!owners.some((o) => o.id === me.id)) owners.unshift({ id: me.id, name: me.full_name || me.email });

  const defaultCurrency = typeof setting.data?.value === "string" ? setting.data.value : "EUR";
  const currencies = CURRENCIES.includes(defaultCurrency) ? CURRENCIES : [defaultCurrency, ...CURRENCIES];

  return (
    <>
      <Link href="/tenders" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" aria-hidden />
        Tenders
      </Link>
      <PageHeader title="New tender" description="Only the reference, title and client are required. You can fill in the rest later." />

      <TenderForm
        initial={{ referenceNo, priority: "medium", currency: defaultCurrency, ownerId: me.id }}
        currencies={currencies}
        owners={owners}
        canChooseOwner={me.role !== "member"}
        clientSuggestions={clientSuggestions}
        categorySuggestions={categorySuggestions}
      />
    </>
  );
}
