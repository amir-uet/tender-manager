// =====================================================================
//  components/dashboard/print-button.tsx                      Step 7.6
//  "Print" on the Dashboard: opens the browser's print window, where
//  people can print on paper or choose "Save as PDF" as the printer.
//  The printed look (A4 landscape, no sidebar, colours kept) comes from
//  app/print.css and the print: classes in the layout.
//
//  Hidden on phones: printing from a phone is rare and the header row
//  there is already full with the two filters.
// =====================================================================

"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrintButton() {
  return (
    <Button
      variant="outline"
      className="hidden sm:inline-flex"
      onClick={() => window.print()}
      title="Print, or choose “Save as PDF” in the print window"
    >
      <Printer className="size-4" aria-hidden />
      Print
    </Button>
  );
}
