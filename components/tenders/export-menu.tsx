// =====================================================================
//  components/tenders/export-menu.tsx                         Step 7.3
//  The "Export" button on a tender page, as a small menu:
//
//    [⤓ Export ▾]
//      PDF summary       — opens in a new tab, to read, print or save
//      Excel workbook    — downloads the full pack (5 sheets)
//
//  Both items are plain links to the export routes, so the browser
//  handles the file itself (no JavaScript download code needed).
// =====================================================================

"use client";

import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { ChevronDown, Download, FileSpreadsheet, FileText } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

// Same look as the app's other menu items (components/ui/dropdown-menu)
const ITEM_CLASS =
  "cn-dropdown-menu-item relative flex cursor-default items-start outline-hidden select-none [&_svg]:pointer-events-none [&_svg]:shrink-0";

export function ExportMenu({ tenderId }: { tenderId: string }) {
  const base = `/api/export/tenders/${tenderId}`;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" aria-label="Export this tender" />}>
        <Download className="size-4" aria-hidden />
        Export
        <ChevronDown className="size-4 text-muted-foreground" aria-hidden />
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-72">
        {/* LinkItem = a real <a> link inside the menu */}
        <MenuPrimitive.LinkItem
          data-slot="dropdown-menu-item"
          href={`${base}/pdf`}
          target="_blank"
          rel="noopener"
          closeOnClick
          className={cn(ITEM_CLASS)}
        >
          <FileText className="mt-0.5 size-4" aria-hidden />
          <span className="flex flex-col">
            <span>PDF summary</span>
            <span className="text-xs text-muted-foreground">Opens in a new tab to print or save</span>
          </span>
        </MenuPrimitive.LinkItem>

        <MenuPrimitive.LinkItem
          data-slot="dropdown-menu-item"
          href={base}
          download
          closeOnClick
          className={cn(ITEM_CLASS)}
        >
          <FileSpreadsheet className="mt-0.5 size-4" aria-hidden />
          <span className="flex flex-col">
            <span>Excel workbook</span>
            <span className="text-xs text-muted-foreground">Tasks, documents, versions and history</span>
          </span>
        </MenuPrimitive.LinkItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
