// =====================================================================
//  app/(app)/notifications/actions.ts
//  Server Actions behind the notification bell.
//    getNotifications()  latest 15 + unread count (when the bell opens)
//    getUnreadCount()    just the number (checked every minute)
//    markRead(id)        when you click a notification
//    markAllRead()       "Mark all as read"
//
//  RLS makes sure everyone only ever sees and changes THEIR OWN
//  notifications, so no extra user filter is needed for safety — the
//  user_id filter below just keeps the queries fast.
// =====================================================================
"use server";

import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { NotificationItem } from "@/lib/notifications";

export async function getUnreadCount(): Promise<number> {
  const me = await requireProfile();
  const supabase = await createClient();
  // head: true → only the count comes back, not the rows
  const { count } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", me.id)
    .is("read_at", null);
  return count ?? 0;
}

export async function getNotifications(): Promise<{ items: NotificationItem[]; unread: number }> {
  const me = await requireProfile();
  const supabase = await createClient();

  const [{ data }, unread] = await Promise.all([
    supabase
      .from("notifications")
      .select("id, kind, title, body, read_at, created_at, tender_id, task_id, tender:tenders(reference_no, title)")
      .eq("user_id", me.id)
      .order("created_at", { ascending: false })
      .limit(15),
    getUnreadCount(),
  ]);

  return { items: (data ?? []) as unknown as NotificationItem[], unread };
}

export async function markRead(id: number): Promise<void> {
  const me = await requireProfile();
  if (!Number.isInteger(id)) return;
  const supabase = await createClient();
  await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", me.id)
    .is("read_at", null);
}

export async function markAllRead(): Promise<void> {
  const me = await requireProfile();
  const supabase = await createClient();
  await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", me.id)
    .is("read_at", null);
}
