// =====================================================================
//  components/layout/notification-bell.tsx
//  Bell in the top header with the number of unread notifications.
//  Clicking it opens a panel with the latest 15.
//
//  Keeping the number fresh without page reloads:
//    - checked again every 60 seconds
//    - checked when you come back to the browser tab
//    - checked when you move to another page in the app
//
//  Built directly on Base UI's Popover (no extra shadcn component needed).
// =====================================================================
"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Popover } from "@base-ui/react/popover";
import { Bell, CheckCheck } from "lucide-react";
import { cn } from "cn";
import { getNotifications, getUnreadCount, markAllRead, markRead } from "@/app/(app)/notifications/actions";
import { notificationHref, timeAgo, type NotificationItem } from "@/lib/notifications";

export function NotificationBell({ initialUnread }: { initialUnread: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(initialUnread);
  const [items, setItems] = useState<NotificationItem[] | null>(null); // null = not loaded yet
  const [isPending, startTransition] = useTransition();

  // Refresh just the number (cheap)
  const refreshCount = useCallback(() => {
    getUnreadCount().then(setUnread).catch(() => {});
  }, []);

  // Every 60 s, and whenever the tab gets focus again
  useEffect(() => {
    const timer = setInterval(refreshCount, 60_000);
    window.addEventListener("focus", refreshCount);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refreshCount);
    };
  }, [refreshCount]);

  // On every page change inside the app
  useEffect(() => {
    refreshCount();
  }, [pathname, refreshCount]);

  // Load the list each time the panel opens
  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      startTransition(async () => {
        const result = await getNotifications();
        setItems(result.items);
        setUnread(result.unread);
      });
    }
  }

  function openItem(n: NotificationItem) {
    if (!n.read_at) {
      markRead(n.id).catch(() => {}); // don't wait for it
      setUnread((u) => Math.max(0, u - 1));
    }
    setOpen(false);
    router.push(notificationHref(n));
  }

  function readAll() {
    startTransition(async () => {
      await markAllRead();
      setUnread(0);
      setItems((list) => list?.map((n) => ({ ...n, read_at: n.read_at ?? new Date().toISOString() })) ?? null);
    });
  }

  const badge = unread > 9 ? "9+" : String(unread);

  return (
    <Popover.Root open={open} onOpenChange={handleOpenChange}>
      <Popover.Trigger
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
        className="relative flex size-9 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-muted"
      >
        <Bell className="size-5" aria-hidden />
        {unread > 0 && (
          <span
            aria-hidden
            className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold tabular-nums text-primary-foreground ring-2 ring-background"
          >
            {badge}
          </span>
        )}
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Positioner sideOffset={8} align="end" className="z-50">
          <Popover.Popup className="w-[22rem] max-w-[calc(100vw-1.5rem)] origin-(--transform-origin) rounded-lg border bg-popover text-popover-foreground shadow-lg outline-none">
            <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
              <Popover.Title className="text-sm font-semibold">Notifications</Popover.Title>
              {unread > 0 && (
                <button
                  type="button"
                  onClick={readAll}
                  disabled={isPending}
                  className="flex items-center gap-1 rounded text-xs font-medium text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                >
                  <CheckCheck className="size-3.5" aria-hidden />
                  Mark all as read
                </button>
              )}
            </div>

            {items === null ? (
              <p className="px-4 py-8 text-center text-sm text-muted-foreground">Loading...</p>
            ) : items.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                No notifications yet. Task assignments and deadline reminders will show up here.
              </p>
            ) : (
              <ul className="max-h-[26rem] divide-y overflow-y-auto">
                {items.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => openItem(n)}
                      className="flex w-full gap-3 px-4 py-3 text-left outline-none hover:bg-muted/60 focus-visible:bg-muted"
                    >
                      {/* Green dot = unread */}
                      <span
                        aria-hidden
                        className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-primary")}
                      />
                      <span className="min-w-0 flex-1">
                        <span className={cn("block text-sm", !n.read_at && "font-semibold")}>
                          {n.title}
                          {!n.read_at && <span className="sr-only"> (unread)</span>}
                        </span>
                        {n.body && <span className="mt-0.5 block truncate text-sm text-muted-foreground">{n.body}</span>}
                        <span className="mt-1 flex gap-3 text-xs text-muted-foreground">
                          {n.tender && <span className="tabular-nums">{n.tender.reference_no}</span>}
                          <span>{timeAgo(n.created_at)}</span>
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
