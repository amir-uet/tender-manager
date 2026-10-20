// =====================================================================
//  scripts/backup-documents.mjs                               Step 9.3
//  Copies EVERY uploaded document (every version, archived tenders
//  included) from Supabase Storage to a folder on your computer.
//
//  WHY: Supabase database backups (Pro plan) and `supabase db dump` do
//  NOT include files in Storage. This script is the backup for them.
//
//  RUN (from the project folder, Node 20.6+):
//      node --env-file=.env.local scripts/backup-documents.mjs
//      node --env-file=.env.local scripts/backup-documents.mjs D:\Backups\tenders
//
//  It needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY (read-only
//  use here: it lists the versions and downloads the files, it never
//  changes or deletes anything).
//
//  RESULT (default folder: backups/documents-<date>/):
//      TND-2026-001/
//        Technical proposal/
//          v1 - proposal.pdf
//          v2 - proposal-final.pdf
//      manifest.csv   one line per file: tender, document, version,
//                     original Storage path (needed to put files back),
//                     where it was saved, and OK / FAILED
//
//  Running it again into the same folder only downloads what's new
//  (files already there with the right size are skipped).
//  Exit code 1 if any file failed, so a scheduled run can alert you.
// =====================================================================

import { createClient } from "@supabase/supabase-js";
import { mkdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const BUCKET = "tender-documents";
const PAGE = 1000;       // rows per database request (the API's maximum)
const PARALLEL = 4;      // downloads at the same time

// ---------------------------------------------------------------------
// 0. Settings
// ---------------------------------------------------------------------
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
if (!url || !secretKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY.");
  console.error("Run it like this:  node --env-file=.env.local scripts/backup-documents.mjs");
  process.exit(1);
}
const supabase = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });

const today = new Date().toISOString().slice(0, 10);
const outDir = path.resolve(process.argv[2] ?? path.join("backups", `documents-${today}`));

// A name that is safe as a folder/file name on Windows, macOS and Linux
function safe(name, fallback = "unnamed") {
  const cleaned = String(name ?? "")
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_") // characters Windows forbids
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/, "");                     // Windows: no trailing dot/space
  return (cleaned || fallback).slice(0, 120);
}

// One CSV cell (Excel-friendly; formulas can't sneak in)
function csv(value) {
  let s = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}

// ---------------------------------------------------------------------
// 1. Every document version, with its document and tender
// ---------------------------------------------------------------------
async function loadVersions() {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("document_versions")
      .select(
        `id, version_no, storage_path, file_name, file_size, uploaded_at,
         document:documents!document_versions_document_id_fkey(name, category,
           tender:tenders!documents_tender_id_fkey(reference_no, title))`
      )
      .order("uploaded_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`Couldn't list the documents: ${error.message}`);
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}

// ---------------------------------------------------------------------
// 2. Download one file (skipped if already saved with the same size)
// ---------------------------------------------------------------------
async function backupOne(v) {
  const reference = safe(v.document?.tender?.reference_no, "no-tender");
  const docName = safe(v.document?.name, "document");
  const fileName = safe(`v${v.version_no} - ${v.file_name}`);
  const relative = path.join(reference, docName, fileName);
  const target = path.join(outDir, relative);

  try {
    const existing = await stat(target).catch(() => null);
    if (existing && existing.size === Number(v.file_size)) return { v, relative, status: "OK (already saved)" };

    const { data, error } = await supabase.storage.from(BUCKET).download(v.storage_path);
    if (error || !data) throw new Error(error?.message || "no data");
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, Buffer.from(await data.arrayBuffer()));
    return { v, relative, status: "OK" };
  } catch (e) {
    return { v, relative, status: `FAILED: ${e.message}` };
  }
}

// ---------------------------------------------------------------------
// 3. Run: list, download a few at a time, write the manifest
// ---------------------------------------------------------------------
const versions = await loadVersions();
console.log(`${versions.length} file versions found. Saving to ${outDir}`);
await mkdir(outDir, { recursive: true });

const results = [];
let next = 0;
async function worker() {
  while (next < versions.length) {
    const v = versions[next++];
    const r = await backupOne(v);
    results.push(r);
    if (!r.status.startsWith("OK")) console.error(`  ${r.relative}: ${r.status}`);
    if (results.length % 25 === 0) console.log(`  ${results.length} / ${versions.length}`);
  }
}
await Promise.all(Array.from({ length: PARALLEL }, worker));

// Same order as the database list, so the manifest is stable
results.sort((a, b) => versions.indexOf(a.v) - versions.indexOf(b.v));
const header = ["Tender", "Tender title", "Document", "Category", "Version", "File name", "Size (bytes)", "Uploaded at", "Storage path", "Saved as", "Status"];
const lines = results.map(({ v, relative, status }) =>
  [v.document?.tender?.reference_no, v.document?.tender?.title, v.document?.name, v.document?.category, v.version_no,
   v.file_name, v.file_size, v.uploaded_at, v.storage_path, relative, status].map(csv).join(",")
);
// \uFEFF = BOM, so Excel opens the accents (ł, ö, é…) correctly
await writeFile(path.join(outDir, "manifest.csv"), "\uFEFF" + [header.map(csv).join(","), ...lines].join("\r\n") + "\r\n");

const failed = results.filter((r) => !r.status.startsWith("OK")).length;
const total = results.reduce((sum, r) => sum + (r.status.startsWith("OK") ? Number(r.v.file_size) || 0 : 0), 0);
console.log(`Done: ${results.length - failed} saved (${(total / 1024 / 1024).toFixed(1)} MB), ${failed} failed.`);
console.log(`List of files: ${path.join(outDir, "manifest.csv")}`);
process.exit(failed ? 1 : 0);
