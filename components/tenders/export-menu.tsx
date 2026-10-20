// =====================================================================
//  components/tenders/export-menu.tsx                  Step 7.3 / 7.4
//  The "Export" button as a small menu:
//
//    [⤓ Export ▾]
//      PDF …            — opens in a new tab, to read, print or save
//      Excel workbook   — downloads the file
//
//  Used in two places:
//    Tender page:   <ExportMenu tenderId="…" />                (7.3)
//                   PDF summary + Excel pack of ONE tender
//    Tenders list:  <ExportMenu pdfHref="…" excelHref="…" />   (7.4)
//                   PDF + Excel of exactly the tenders listed
//                   (the word "Export" hides on phones to save room)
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

type Props =
  | { tenderId: string }                    // one tender
  | { pdfHref: string; excelHref: string }; // the tender list

// Same look as the app's other menu items (components/ui/dropdown-menu)
const ITEM_CLASS =
  "cn-dropdown-menu-item relative flex cursor-default items-start outline-hidden select-none [&_svg]:pointer-events-none [&_svg]:shrink-0";

export function ExportMenu(props: Props) {
  const single = "tenderId" in props;

  // Where each item goes, and what it says
  const items = single
    ? {
        label: "Export this tender",
        pdf: { href: `/api/export/tenders/${props.tenderId}/pdf`, title: "PDF summary", hint: "Opens in a new tab to print or save" },
        excel: { href: `/api/export/tenders/${props.tenderId}`, title: "Excel workbook", hint: "Tasks, documents, versions and history" },
      }
    : {
        label: "Export this list",
        pdf: { href: props.pdfHref, title: "PDF list", hint: "Opens in a new tab to print or save" },
        excel: { href: props.excelHref, title: "Excel workbook", hint: "Every column, ready to sort and filter" },
      };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" aria-label={items.label} title={items.label} />}>
        <Download className="size-4" aria-hidden />
        {/* On the list, phones show just the icon (the toolbar is busy) */}
        <span className={single ? undefined : "hidden sm:inline"}>Export</span>
        <ChevronDown className="size-4 text-muted-foreground" aria-hidden />
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-72">
        {/* LinkItem = a real <a> link inside the menu */}
        <MenuPrimitive.LinkItem
          data-slot="dropdown-menu-item"
          href={items.pdf.href}
          target="_blank"
          rel="noopener"
          closeOnClick
          className={cn(ITEM_CLASS)}
        >
          <FileText className="mt-0.5 size-4" aria-hidden />
          <span className="flex flex-col">
            <span>{items.pdf.title}</span>
            <span className="text-xs text-muted-foreground">{items.pdf.hint}</span>
          </span>
        </MenuPrimitive.LinkItem>

        <MenuPrimitive.LinkItem
          data-slot="dropdown-menu-item"
          href={items.excel.href}
          download
          closeOnClick
          className={cn(ITEM_CLASS)}
        >
          <FileSpreadsheet className="mt-0.5 size-4" aria-hidden />
          <span className="flex flex-col">
            <span>{items.excel.title}</span>
            <span className="text-xs text-muted-foreground">{items.excel.hint}</span>
          </span>
        </MenuPrimitive.LinkItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
