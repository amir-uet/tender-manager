// =====================================================================
//  lib/documents.ts
//  Shared rules for tender documents (browser and server).
//
//  Files live in the PRIVATE Supabase Storage bucket "tender-documents":
//    <tender id>/<document id>/<random id>-<cleaned file name>
//  The first folder is the tender id — the storage policy uses it to
//  check the uploader may edit that tender. Files are only ever opened
//  through short-lived signed links (see app/api/documents/...).
// =====================================================================

export const DOCUMENTS_BUCKET = "tender-documents";

// Must match the bucket's file_size_limit (25 MB in the migration)
export const MAX_UPLOAD_MB = 25;
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;

export type DocumentCategory = "rfp" | "proposal" | "pricing" | "legal" | "other";

// Order = order of the sections on the Documents tab
export const DOCUMENT_CATEGORIES: { key: DocumentCategory; label: string; hint: string }[] = [
  { key: "rfp", label: "Client documents", hint: "Tender notice, RFP, specifications, Q&A from the client" },
  { key: "proposal", label: "Proposal", hint: "Our technical proposal. Needed before a tender can be marked Submitted." },
  { key: "pricing", label: "Pricing", hint: "Price schedules, cost calculations" },
  { key: "legal", label: "Legal", hint: "Contracts, declarations, certificates, guarantees" },
  { key: "other", label: "Other", hint: "Anything else" },
];

export const CATEGORY_LABELS = Object.fromEntries(DOCUMENT_CATEGORIES.map((c) => [c.key, c.label])) as Record<DocumentCategory, string>;

// File types people may upload (checked in the browser AND on the server)
export const ALLOWED_EXTENSIONS = [
  "pdf", "doc", "docx", "xls", "xlsx", "csv", "ppt", "pptx", "txt", "rtf", "odt", "ods",
  "png", "jpg", "jpeg", "zip",
];
export const ACCEPT_ATTRIBUTE = ALLOWED_EXTENSIONS.map((e) => `.${e}`).join(",");

export function fileExtension(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  return dot >= 0 ? fileName.slice(dot + 1).toLowerCase() : "";
}

// Returns an error message, or null when the file is fine
export function checkFile(file: { name: string; size: number }): string | null {
  if (!ALLOWED_EXTENSIONS.includes(fileExtension(file.name))) {
    return "That file type isn't allowed. Use PDF, Word, Excel, PowerPoint, images, text or ZIP.";
  }
  if (file.size === 0) return "That file is empty.";
  if (file.size > MAX_UPLOAD_BYTES) return `Files can be up to ${MAX_UPLOAD_MB} MB.`;
  return null;
}

// Storage keys are safest with plain characters only:
// "Technische Angebot (final).pdf" → "Technische-Angebot-final.pdf"
export function storageSafeName(fileName: string): string {
  const ext = fileExtension(fileName);
  const base = fileName.slice(0, fileName.length - (ext ? ext.length + 1 : 0));
  const clean = base
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "") // drop accents
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80) || "file";
  return ext ? `${clean}.${ext}` : clean;
}

// Name suggestion from a file name: "technical_proposal-v2.pdf" → "technical proposal v2"
export function nameFromFile(fileName: string): string {
  const ext = fileExtension(fileName);
  return fileName.slice(0, fileName.length - (ext ? ext.length + 1 : 0)).replace(/[_-]+/g, " ").trim();
}

// 2516582 → "2.4 MB"
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// Opening in the browser makes sense for these; others just download
export function canPreview(fileName: string): boolean {
  return ["pdf", "png", "jpg", "jpeg", "txt"].includes(fileExtension(fileName));
}
