// =====================================================================
//  components/layout/scroll-strip.tsx                         Step 9.1
//  A row of tabs that scrolls sideways on narrow phones (instead of
//  wrapping), and keeps the ACTIVE tab in view.
//
//  Without this, a phone opened on e.g. ?tab=activity showed the first
//  tabs only: the active one sat off-screen to the right, so you
//  couldn't see which section you were in.
//
//  Use it in place of <nav>:
//    <ScrollStrip label="Tender sections" activeKey={active} className="…">
//      <ul>… links, the active one with aria-current="page" …</ul>
//    </ScrollStrip>
//  `activeKey` changes when another tab is chosen, so the strip re-centres.
//  Only the strip moves sideways; the page itself never scrolls.
// =====================================================================
"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

export function ScrollStrip({
  label,
  activeKey,
  className,
  children,
}: {
  label: string;
  activeKey: string;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);

  // Runs before the browser paints, so the strip never visibly jumps
  useLayoutEffect(() => {
    const strip = ref.current;
    const active = strip?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!strip || !active || strip.scrollWidth <= strip.clientWidth) return; // nothing hidden

    const stripBox = strip.getBoundingClientRect();
    const tabBox = active.getBoundingClientRect();
    if (tabBox.left >= stripBox.left && tabBox.right <= stripBox.right) return; // already visible

    // Centre the active tab (the browser stops at either end by itself)
    strip.scrollLeft += tabBox.left - stripBox.left - (stripBox.width - tabBox.width) / 2;
  }, [activeKey]);

  return (
    <nav ref={ref} aria-label={label} className={className}>
      {children}
    </nav>
  );
}
