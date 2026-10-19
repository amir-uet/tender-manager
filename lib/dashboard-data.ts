// =====================================================================
//  lib/dashboard-data.ts                   *** SERVER ONLY ***  Step 6.1
//  Loads everything the Dashboard shows, in one go (all queries run at
//  the same time). Reads with the signed-in person's permissions (RLS).
//
//  ~60 tenders a year, so ALL current (not archived) tenders are loaded
//  and the numbers are worked out in lib/dashboard.ts — simpler and
//  just as fast as many small counting queries.
// =====================================================================

import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { loadGlobalActivity, type GlobalFeedData } from "@/lib/activity-data";
import type { DashTender } from "@/lib/dashboard";

type Supabase = Awaited<ReturnType<typeof createClient>>;

// Owner filter: everyone, only me, or one person's id
export type OwnerFilter = "all" | "me" | string;

export type DashboardTender = DashTender & {
  reference_no: string;
  title: string;
  client_name: string;
  owner: { id: string; full_name: string; email: string } | null;
};

export type MyTask = {
  id: string;
  title: string;
  due_date: string | null;
  tender: { id: string; reference_no: string; title: string } | null;
};

export type DashboardData = {
  tenders: DashboardTender[];
  mainCurrency: string;
  owners: { id: string; name: string }[]; // choices for the owner filter
  myTasks: MyTask[];                        // my open tasks, soonest first (max 6)
  myTaskCount: number;                      // all my open tasks
  activity: GlobalFeedData;                 // latest changes, all tenders
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function loadDashboard(supabase: Supabase, meId: string, owner: OwnerFilter): Promise<DashboardData> {
  // Current tenders, optionally only one owner's
  let tenderQuery = supabase
    .from("tenders")
    .select(
      `id, reference_no, title, client_name, status, estimated_value, currency, submission_deadline, outcome_date,
       owner:profiles!tenders_owner_id_fkey(id, full_name, email)`
    )
    .is("archived_at", null);
  if (owner === "me") tenderQuery = tenderQuery.eq("owner_id", meId);
  else if (UUID.test(owner)) tenderQuery = tenderQuery.eq("owner_id", owner);

  const [
    { data: tenders },
    { data: currencySetting },
    { data: people },
    { data: taskRows },
    activity,
  ] = await Promise.all([
    tenderQuery,
    // The company's main currency (Admin settings), shown first
    supabase.from("app_settings").select("value").eq("key", "default_currency").maybeSingle(),
    // People who can own tenders, for the owner filter
    supabase
      .from("profiles")
      .select("id, full_name, email")
      .eq("is_active", true)
      .in("role", ["admin", "manager", "member"])
      .is("anonymised_at", null)
      .order("full_name"),
    // ALL my open tasks (a few dozen at most), soonest first, no due date
    // last. Tasks on archived tenders are dropped below, like on My tasks.
    supabase
      .from("tasks")
      .select("id, title, due_date, tender:tenders!tasks_tender_id_fkey(id, reference_no, title, archived_at)")
      .eq("assignee_id", meId)
      .eq("status", "open")
      .order("due_date", { ascending: true, nullsFirst: false }),
    // A few more rows than shown: some log rows don't become a line
    // (e.g. the first file of a new document)
    loadGlobalActivity(supabase, null, 20),
  ]);

  const mainCurrency = typeof currencySetting?.value === "string" ? currencySetting.value : "EUR";

  // Drop tasks whose tender was archived; show the first 6, count all
  type TaskRow = MyTask & { tender: (MyTask["tender"] & { archived_at: string | null }) | null };
  const liveTasks = ((taskRows ?? []) as unknown as TaskRow[])
    .filter((t) => t.tender && !t.tender.archived_at)
    // Soonest first, no due date last ("YYYY-MM-DD" sorts as text)
    .sort((a, b) => (a.due_date ?? "9999-12-31").localeCompare(b.due_date ?? "9999-12-31"));

  return {
    tenders: (tenders ?? []) as unknown as DashboardTender[],
    mainCurrency,
    owners: (people ?? []).map((p) => ({ id: p.id as string, name: (p.full_name as string) || (p.email as string) })),
    myTasks: liveTasks.slice(0, 6),
    myTaskCount: liveTasks.length,
    activity,
  };
}
