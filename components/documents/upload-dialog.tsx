// =====================================================================
//  components/documents/upload-dialog.tsx
//  "Upload document" button + dialog on the Documents tab.
//
//  Pick or drop a file → name it → choose a category → Upload.
//  The file goes straight from the browser to Supabase Storage (so
//  files up to 25 MB work), then recordUpload() saves the details.
// =====================================================================
"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileUp, Upload } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createClient } from "@/lib/supabase/client";
import { recordUpload } from "@/app/(app)/tenders/document-actions";
import {
  ACCEPT_ATTRIBUTE,
  CATEGORY_LABELS,
  checkFile,
  DOCUMENT_CATEGORIES,
  DOCUMENTS_BUCKET,
  formatBytes,
  MAX_UPLOAD_MB,
  nameFromFile,
  storageSafeName,
  type DocumentCategory,
} from "@/lib/documents";

export function UploadDialog({ tenderId }: { tenderId: string }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [nameTouched, setNameTouched] = useState(false); // don't overwrite a typed name
  const [category, setCategory] = useState<DocumentCategory>("rfp");
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function reset() {
    setFile(null);
    setName("");
    setNameTouched(false);
    setCategory("rfp");
    setError(null);
  }

  function chooseFile(f: File | undefined | null) {
    if (!f) return;
    const problem = checkFile(f);
    setError(problem);
    setFile(problem ? null : f);
    if (!problem && !nameTouched) setName(nameFromFile(f.name));
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) return setError("Choose a file to upload.");
    if (name.trim().length < 2) return setError("Give the document a name.");
    const note = String(new FormData(event.currentTarget).get("note") ?? "");
    setError(null);

    startTransition(async () => {
      // Folder: <tender>/<document>/  — the tender id lets the storage
      // policy check that you may edit this tender
      const documentId = crypto.randomUUID();
      const storagePath = `${tenderId}/${documentId}/${crypto.randomUUID().slice(0, 8)}-${storageSafeName(file.name)}`;

      const supabase = createClient();
      const { error: uploadError } = await supabase.storage
        .from(DOCUMENTS_BUCKET)
        .upload(storagePath, file, { contentType: file.type || undefined, upsert: false });

      if (uploadError) {
        const msg = uploadError.message.toLowerCase();
        setError(
          msg.includes("row-level security") || msg.includes("unauthorized")
            ? "You can't upload documents to this tender."
            : msg.includes("size") || msg.includes("too large")
              ? `Files can be up to ${MAX_UPLOAD_MB} MB.`
              : "The upload failed. Check your connection and try again."
        );
        return;
      }

      const result = await recordUpload({
        tenderId,
        documentId,
        name,
        category,
        storagePath,
        fileName: file.name,
        fileSize: file.size,
        mimeType: file.type,
        changeNote: note,
      });

      if (result.ok) {
        toast.success(result.message);
        setOpen(false);
        reset();
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (isPending) return; // don't close mid-upload
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogTrigger render={<Button />}>
        <Upload className="size-4" aria-hidden />
        Upload document
      </DialogTrigger>

      <DialogContent className="sm:max-w-lg">
        <form onSubmit={handleSubmit} className="space-y-5">
          <DialogHeader>
            <DialogTitle>Upload a document</DialogTitle>
            <DialogDescription>PDF, Word, Excel, PowerPoint, images, text or ZIP, up to {MAX_UPLOAD_MB} MB.</DialogDescription>
          </DialogHeader>

          {/* Drop zone: click to browse, or drag a file onto it */}
          <div
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => { e.preventDefault(); setDragOver(false); chooseFile(e.dataTransfer.files?.[0]); }}
            className={cn(
              "rounded-lg border-2 border-dashed p-5 text-center transition-colors",
              dragOver ? "border-primary bg-primary/5" : "border-border"
            )}
          >
            <input
              ref={inputRef}
              id="doc-file"
              type="file"
              accept={ACCEPT_ATTRIBUTE}
              className="sr-only"
              onChange={(e) => chooseFile(e.target.files?.[0])}
            />
            {file ? (
              <div className="flex items-center justify-center gap-3 text-sm">
                <FileUp className="size-5 shrink-0 text-primary" aria-hidden />
                <span className="min-w-0 truncate font-medium">{file.name}</span>
                <span className="shrink-0 text-muted-foreground">{formatBytes(file.size)}</span>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Drag a file here, or</p>
            )}
            <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => inputRef.current?.click()}>
              {file ? "Choose a different file" : "Choose file"}
            </Button>
          </div>

          <div className="space-y-2">
            <Label htmlFor="doc-name">Document name</Label>
            <Input
              id="doc-name"
              value={name}
              onChange={(e) => { setName(e.target.value); setNameTouched(true); }}
              placeholder="e.g. Technical proposal"
              required
            />
          </div>

          <div className="space-y-2">
            <Label id="doc-category-label">Category</Label>
            <Select
              items={CATEGORY_LABELS}
              value={category}
              onValueChange={(v) => typeof v === "string" && setCategory(v as DocumentCategory)}
            >
              <SelectTrigger aria-labelledby="doc-category-label" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DOCUMENT_CATEGORIES.map((c) => (
                  <SelectItem key={c.key} value={c.key}>{c.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">{DOCUMENT_CATEGORIES.find((c) => c.key === category)?.hint}</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="doc-note">
              Note <span className="ml-1 font-normal text-muted-foreground">(optional)</span>
            </Label>
            <Input id="doc-note" name="note" placeholder="e.g. Received from client portal on 18 Oct" maxLength={500} />
          </div>

          {error && (
            <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}

          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" disabled={isPending} />}>Cancel</DialogClose>
            <Button type="submit" disabled={isPending || !file}>
              {isPending ? "Uploading..." : "Upload"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
