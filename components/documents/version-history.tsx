// =====================================================================
//  components/documents/version-history.tsx                  Step 4.2
//  "Version history" dialog for one document, opened from its "⋯"
//  menu or by clicking its version badge (v3).
//
//  Lists every version, newest first:
//    v3  Current   file name · size · date and time, by who
//                  "What changed" note
//    View / Download any version.
//    Restore (people who can edit the tender): copies that old file
//    back as a NEW version, so nothing in the history is lost.
// =====================================================================
"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, Eye, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { restoreVersion } from "@/app/(app)/tenders/document-actions";
import { formatDateTime } from "@/lib/dates";
import { canPreview, formatBytes } from "@/lib/documents";

export type VersionItem = {
  id: string;
  version_no: number;
  file_name: string;
  file_size: number;
  uploaded_at: string;
  change_note: string | null;
  uploader: { full_name: string; email: string } | null;
};

type Props = {
  doc: { id: string; name: string };
  versions: VersionItem[];        // newest first
  currentId: string | null;       // the version people get by default
  canRestore: boolean;            // can edit the tender
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function VersionHistory({ doc, versions, currentId, canRestore, open, onOpenChange }: Props) {
  const router = useRouter();
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function restore(versionId: string) {
    setRestoringId(versionId);
    startTransition(async () => {
      const result = await restoreVersion(versionId);
      if (result.ok) {
        toast.success(result.message);
        router.refresh(); // the list updates; the dialog stays open
      } else {
        toast.error(result.error);
      }
      setRestoringId(null);
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Version history</DialogTitle>
          <DialogDescription>
            <span className="font-medium text-foreground">{doc.name}</span>
            {" · "}
            {versions.length} {versions.length === 1 ? "version" : "versions"}. Every upload is kept.
          </DialogDescription>
        </DialogHeader>

        {/* Scrolls inside the dialog when there are many versions */}
        <ol className="-mx-1 max-h-[60vh] divide-y overflow-y-auto px-1">
          {versions.map((v) => {
            const isCurrent = v.id === currentId;
            return (
              <li key={v.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:gap-3">
                {/* Version number, file details and note */}
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-sm font-medium">
                    <span className="tabular-nums">v{v.version_no}</span>
                    {isCurrent && (
                      <span className="rounded bg-primary/10 px-1.5 py-0.5 text-xs font-medium text-primary">Current</span>
                    )}
                  </p>
                  <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                    <span className="max-w-64 truncate">{v.file_name}</span>
                    <span className="tabular-nums">{formatBytes(v.file_size)}</span>
                    <span>
                      {formatDateTime(v.uploaded_at)}
                      {v.uploader && `, by ${v.uploader.full_name || v.uploader.email}`}
                    </span>
                  </p>
                  {v.change_note && <p className="mt-1 text-sm text-foreground/90">{v.change_note}</p>}
                </div>

                {/* Actions */}
                <div className="flex shrink-0 items-center gap-1">
                  {canPreview(v.file_name) && (
                    <a
                      href={`/api/documents/${v.id}?view=1`}
                      target="_blank"
                      rel="noopener"
                      aria-label={`View v${v.version_no}`}
                      className={buttonVariants({ variant: "ghost", size: "sm" })}
                    >
                      <Eye className="size-4" aria-hidden />
                      View
                    </a>
                  )}
                  <a
                    href={`/api/documents/${v.id}`}
                    aria-label={`Download v${v.version_no}`}
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                  >
                    <Download className="size-4" aria-hidden />
                    Download
                  </a>
                  {canRestore && !isCurrent && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isPending}
                      aria-label={`Restore v${v.version_no}`}
                      onClick={() => restore(v.id)}
                    >
                      <RotateCcw className="size-4" aria-hidden />
                      {restoringId === v.id ? "Restoring..." : "Restore"}
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ol>

        {canRestore && versions.length > 1 && (
          <p className="text-xs text-muted-foreground">
            Restoring copies the old file as a new version, so you can always go back.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
