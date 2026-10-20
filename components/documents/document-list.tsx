// =====================================================================
//  components/documents/document-list.tsx
//  The Documents tab: documents grouped by category (Client documents,
//  Proposal, Pricing, Legal, Other), each showing its current file.
//
//  Each row:
//    v3 badge   click to see the version history            (Step 4.2)
//    View       opens PDFs / images in a new browser tab
//    Download   saves the current file under its original name
//    ⋯ menu     Upload new version   (people who can edit)   (Step 4.2)
//               Version history      (everyone)              (Step 4.2)
//               Delete               (managers and admins)
//
//  STEP 9.1 CHANGE: the version badge (v1, v2…) is at least 24 px, so
//  it can be tapped on a phone.
// =====================================================================
"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Download,
  Eye,
  FileArchive,
  FileImage,
  FileSpreadsheet,
  FileText,
  File as FileIcon,
  History,
  MoreHorizontal,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { UploadDialog } from "@/components/documents/upload-dialog";
import { VersionHistory, type VersionItem } from "@/components/documents/version-history";
import { deleteDocument } from "@/app/(app)/tenders/document-actions";
import { formatDate } from "@/lib/dates";
import { canPreview, DOCUMENT_CATEGORIES, fileExtension, formatBytes, type DocumentCategory } from "@/lib/documents";

export type DocumentItem = {
  id: string;
  name: string;
  category: DocumentCategory;
  current_version_id: string | null;
  versions: VersionItem[]; // newest first
};

type Props = {
  tenderId: string;
  documents: DocumentItem[];
  canUpload: boolean;  // can edit the tender
  canDelete: boolean;  // managers and admins
};

export function DocumentList({ tenderId, documents, canUpload, canDelete }: Props) {
  const groups = DOCUMENT_CATEGORIES
    .map((c) => ({ ...c, docs: documents.filter((d) => d.category === c.key) }))
    .filter((g) => g.docs.length > 0);

  return (
    <section aria-labelledby="docs-heading" className="max-w-4xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="docs-heading" className="text-base font-semibold">Documents</h2>
          <p className="text-sm text-muted-foreground">
            {documents.length === 0 ? "No documents yet" : `${documents.length} ${documents.length === 1 ? "document" : "documents"}`}
          </p>
        </div>
        {canUpload && <UploadDialog tenderId={tenderId} />}
      </div>

      {documents.length === 0 ? (
        <div className="rounded-lg border border-dashed bg-background px-6 py-10 text-center">
          <p className="font-medium">Keep every file for this bid in one place</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            Upload the client&apos;s tender documents, your proposal, pricing and legal papers.
            A proposal document is needed before the tender can be marked Submitted.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {groups.map((g) => (
            <div key={g.key}>
              <h3 className="mb-2 text-sm font-semibold">{g.label}</h3>
              <ul className="divide-y rounded-lg border bg-background">
                {g.docs.map((d) => (
                  <DocumentRow key={d.id} tenderId={tenderId} doc={d} canUpload={canUpload} canDelete={canDelete} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

// Icon that matches the file type
function TypeIcon({ fileName }: { fileName?: string }) {
  const ext = fileName ? fileExtension(fileName) : "";
  const Icon = ["xls", "xlsx", "csv", "ods"].includes(ext)
    ? FileSpreadsheet
    : ["png", "jpg", "jpeg"].includes(ext)
      ? FileImage
      : ext === "zip"
        ? FileArchive
        : ["pdf", "doc", "docx", "txt", "rtf", "odt", "ppt", "pptx"].includes(ext)
          ? FileText
          : FileIcon;
  return <Icon className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />;
}

type RowProps = { tenderId: string; doc: DocumentItem; canUpload: boolean; canDelete: boolean };

function DocumentRow({ tenderId, doc, canUpload, canDelete }: RowProps) {
  const router = useRouter();
  // Which dialog is open for this row (only one at a time)
  const [dialog, setDialog] = useState<"version" | "history" | "delete" | null>(null);
  const [isPending, startTransition] = useTransition();

  // The current file: the version the document points at
  const v = doc.versions.find((x) => x.id === doc.current_version_id) ?? doc.versions[0] ?? null;

  // Opens/closes one dialog; closing any of them sets "none open"
  const dialogProps = (name: "version" | "history" | "delete") => ({
    open: dialog === name,
    onOpenChange: (open: boolean) => setDialog(open ? name : null),
  });

  function remove() {
    startTransition(async () => {
      const result = await deleteDocument(doc.id);
      if (result.ok) {
        toast.success(result.message);
        setDialog(null);
        router.refresh();
      } else {
        toast.error(result.error);
      }
    });
  }

  return (
    // Phone: name/details on top, buttons on their own line below.
    // Desktop: everything on one line, buttons on the right.
    <li className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:gap-3">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <TypeIcon fileName={v?.file_name} />

        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
            {doc.name}
            {v && (
              // The version badge doubles as a shortcut to the history
              <button
                type="button"
                onClick={() => setDialog("history")}
                aria-label={`Version history of ${doc.name}`}
                title="Version history"
                // Step 9.1: at least 24 × 24 px, so it can be tapped
                className="inline-flex min-h-6 min-w-7 items-center justify-center rounded bg-muted px-1.5 text-xs font-medium tabular-nums text-muted-foreground outline-none hover:bg-muted-foreground/15 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              >
                v{v.version_no}
              </button>
            )}
          </p>
          {v ? (
            <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
              <span className="max-w-64 truncate">{v.file_name}</span>
              <span className="tabular-nums">{formatBytes(v.file_size)}</span>
              <span>
                {formatDate(v.uploaded_at)}
                {v.uploader && `, by ${v.uploader.full_name || v.uploader.email}`}
              </span>
            </p>
          ) : (
            <p className="mt-0.5 text-xs text-muted-foreground">No file uploaded</p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1 pl-8 sm:pl-0">
        {v && canPreview(v.file_name) && (
          <a href={`/api/documents/${v.id}?view=1`} target="_blank" rel="noopener" className={buttonVariants({ variant: "ghost", size: "sm" })}>
            <Eye className="size-4" aria-hidden />
            View
          </a>
        )}
        {v && (
          <a href={`/api/documents/${v.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Download className="size-4" aria-hidden />
            Download
          </a>
        )}

        {/* ⋯ menu: the less frequent actions */}
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`More actions for ${doc.name}`} />}>
            <MoreHorizontal className="size-4" aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            {canUpload && (
              <DropdownMenuItem onClick={() => setDialog("version")}>
                <Upload className="size-4" aria-hidden />
                Upload new version
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={() => setDialog("history")}>
              <History className="size-4" aria-hidden />
              Version history
            </DropdownMenuItem>
            {canDelete && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={() => setDialog("delete")}>
                  <Trash2 className="size-4" aria-hidden />
                  Delete
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* ---- Dialogs (opened from the menu or the version badge) ---- */}
      {canUpload && <UploadDialog tenderId={tenderId} doc={{ id: doc.id, name: doc.name }} {...dialogProps("version")} />}

      <VersionHistory
        doc={{ id: doc.id, name: doc.name }}
        versions={doc.versions}
        currentId={v?.id ?? null}
        canRestore={canUpload}
        {...dialogProps("history")}
      />

      {canDelete && (
        <Dialog {...dialogProps("delete")}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Delete {doc.name}?</DialogTitle>
              <DialogDescription>
                The document and all {doc.versions.length > 1 ? `${doc.versions.length} versions` : "its versions"} will be
                permanently removed. This can&apos;t be undone.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
              <Button variant="destructive" disabled={isPending} onClick={remove}>
                {isPending ? "Deleting..." : "Delete document"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </li>
  );
}
