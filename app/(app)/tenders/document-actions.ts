// =====================================================================
//  app/(app)/tenders/document-actions.ts
//  Server Actions for tender documents.
//
//  HOW AN UPLOAD WORKS
//    1. The browser uploads the file STRAIGHT to Supabase Storage (not
//       through Vercel, which can't accept requests over 4.5 MB). The
//       storage policy checks the person may edit that tender.
//    2. The browser then calls recordUpload() or recordNewVersion()
//       below, which check everything again and save the rows.
//       Version numbers are assigned by a database trigger, which also
//       makes the newest version the "current" one.
//
//  ACTIONS
//    recordUpload()      a brand-new document (its v1)          Step 4.1
//    recordNewVersion()  another version of an existing one     Step 4.2
//    restoreVersion()    copy an old version back as the newest Step 4.2
//    deleteDocument()    managers and admins only               Step 4.1
// =====================================================================
"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasAdminKey } from "@/lib/supabase/admin";
import { ALLOWED_EXTENSIONS, DOCUMENTS_BUCKET, fileExtension, MAX_UPLOAD_BYTES, storageSafeName } from "@/lib/documents";

export type DocumentResult = { ok: true; message: string } | { ok: false; error: string };

// People who may add files (viewers can only read)
const EDITOR_ROLES = ["admin", "manager", "member"] as const;

// ---------------------------------------------------------------------
// Validation: the details of the uploaded file
// ---------------------------------------------------------------------
const FileSchema = z.object({
  documentId: z.uuid(),
  storagePath: z.string().max(500),
  fileName: z.string().min(1).max(255),
  fileSize: z.number().int().positive().max(MAX_UPLOAD_BYTES, "That file is too large."),
  mimeType: z.string().max(150),
  changeNote: z.string().trim().max(500).transform((v) => (v === "" ? null : v)),
});

// A new document also needs its tender, name and category
const UploadSchema = FileSchema.extend({
  tenderId: z.uuid(),
  name: z.string().trim().min(2, "Give the document a name.").max(200, "Keep the name under 200 characters."),
  category: z.enum(["rfp", "proposal", "pricing", "legal", "other"]),
});

export type UploadInput = z.input<typeof UploadSchema>;
export type NewVersionInput = z.input<typeof FileSchema>;

// The file must sit in this tender + document's folder, with an allowed type
function isValidFile(tenderId: string, documentId: string, storagePath: string, fileName: string) {
  return storagePath.startsWith(`${tenderId}/${documentId}/`) && ALLOWED_EXTENSIONS.includes(fileExtension(fileName));
}

// Remove a stored file (used when saving the rows fails afterwards).
// Only the secret-key client may delete from storage.
async function removeStoredFile(path: string) {
  if (!hasAdminKey()) return;
  await createAdminClient().storage.from(DOCUMENTS_BUCKET).remove([path]);
}

// ---------------------------------------------------------------------
// Save a NEW document after its first file was uploaded
// ---------------------------------------------------------------------
export async function recordUpload(input: UploadInput): Promise<DocumentResult> {
  const me = await requireRole([...EDITOR_ROLES]);

  const parsed = UploadSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "That upload isn't valid." };
  const v = parsed.data;

  if (!isValidFile(v.tenderId, v.documentId, v.storagePath, v.fileName)) {
    return { ok: false, error: "That upload isn't valid." };
  }

  const supabase = await createClient();

  // Make sure the file really arrived in storage
  const { data: exists } = await supabase.storage.from(DOCUMENTS_BUCKET).exists(v.storagePath);
  if (!exists) return { ok: false, error: "The file didn't finish uploading. Try again." };

  // 1. The document (RLS: only people who can edit the tender)
  const { error: docError } = await supabase.from("documents").insert({
    id: v.documentId,
    tender_id: v.tenderId,
    name: v.name,
    category: v.category,
    created_by: me.id,
  });
  if (docError) {
    await removeStoredFile(v.storagePath);
    if (docError.code === "42501") return { ok: false, error: "You can't add documents to this tender." };
    console.error("recordUpload document failed:", docError.code, docError.message);
    return { ok: false, error: "The document wasn't saved. Try again." };
  }

  // 2. Its first version (the trigger numbers it v1 and makes it current)
  const { error: versionError } = await supabase.from("document_versions").insert({
    document_id: v.documentId,
    storage_path: v.storagePath,
    file_name: v.fileName,
    file_size: v.fileSize,
    mime_type: v.mimeType || null,
    change_note: v.changeNote,
    uploaded_by: me.id,
  });
  if (versionError) {
    console.error("recordUpload version failed:", versionError.code, versionError.message);
    // Undo step 1 so no empty document is left behind
    await supabase.from("documents").delete().eq("id", v.documentId);
    await removeStoredFile(v.storagePath);
    return { ok: false, error: "The document wasn't saved. Try again." };
  }

  revalidatePath(`/tenders/${v.tenderId}`);
  return { ok: true, message: `${v.name} uploaded.` };
}

// ---------------------------------------------------------------------
// Save a NEW VERSION of an existing document (file already uploaded)
// ---------------------------------------------------------------------
export async function recordNewVersion(input: NewVersionInput): Promise<DocumentResult> {
  const me = await requireRole([...EDITOR_ROLES]);

  const parsed = FileSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "That upload isn't valid." };
  const v = parsed.data;

  const supabase = await createClient();

  // Which tender does this document belong to? (the path must match it)
  const { data: doc } = await supabase
    .from("documents")
    .select("id, tender_id, name")
    .eq("id", v.documentId)
    .maybeSingle();
  if (!doc) return { ok: false, error: "That document doesn't exist any more." };

  if (!isValidFile(doc.tender_id, doc.id, v.storagePath, v.fileName)) {
    return { ok: false, error: "That upload isn't valid." };
  }

  const { data: exists } = await supabase.storage.from(DOCUMENTS_BUCKET).exists(v.storagePath);
  if (!exists) return { ok: false, error: "The file didn't finish uploading. Try again." };

  // RLS: only people who can edit the tender may add versions.
  // .select() returns the number the trigger gave it.
  const { data: saved, error } = await supabase
    .from("document_versions")
    .insert({
      document_id: doc.id,
      storage_path: v.storagePath,
      file_name: v.fileName,
      file_size: v.fileSize,
      mime_type: v.mimeType || null,
      change_note: v.changeNote,
      uploaded_by: me.id,
    })
    .select("version_no")
    .single();

  if (error || !saved) {
    await removeStoredFile(v.storagePath);
    if (error?.code === "42501") return { ok: false, error: "You can't add versions to this document." };
    console.error("recordNewVersion failed:", error?.code, error?.message);
    return { ok: false, error: "The new version wasn't saved. Try again." };
  }

  revalidatePath(`/tenders/${doc.tender_id}`);
  return { ok: true, message: `${doc.name} is now v${saved.version_no}.` };
}

// ---------------------------------------------------------------------
// Restore an older version.
// Nothing is overwritten: the old file is COPIED and saved as the
// newest version ("Restored from v2"), so the history stays complete
// and the restore itself can be undone the same way.
// ---------------------------------------------------------------------
export async function restoreVersion(versionId: string): Promise<DocumentResult> {
  const me = await requireRole([...EDITOR_ROLES]);
  if (!z.uuid().safeParse(versionId).success) return { ok: false, error: "That version doesn't exist." };

  const supabase = await createClient();

  // The version to restore, with its document
  const { data: old } = await supabase
    .from("document_versions")
    .select(
      `id, version_no, storage_path, file_name, file_size, mime_type,
       document:documents!document_versions_document_id_fkey(id, tender_id, name, current_version_id)`
    )
    .eq("id", versionId)
    .maybeSingle();

  const doc = old?.document as unknown as
    | { id: string; tender_id: string; name: string; current_version_id: string | null }
    | null
    | undefined;
  if (!old || !doc) return { ok: false, error: "That version doesn't exist any more." };
  if (doc.current_version_id === old.id) return { ok: false, error: `v${old.version_no} is already the current version.` };

  // 1. Copy the stored file to a new path in the same folder.
  //    (Storage policy: you must be able to edit this tender.)
  const newPath = `${doc.tender_id}/${doc.id}/${crypto.randomUUID().slice(0, 8)}-${storageSafeName(old.file_name)}`;
  const { error: copyError } = await supabase.storage.from(DOCUMENTS_BUCKET).copy(old.storage_path, newPath);
  if (copyError) {
    const msg = copyError.message.toLowerCase();
    if (msg.includes("row-level security") || msg.includes("unauthorized")) {
      return { ok: false, error: "You can't restore versions on this tender." };
    }
    console.error("restoreVersion copy failed:", copyError.message);
    return { ok: false, error: "The version wasn't restored. Try again." };
  }

  // 2. Save it as the newest version (the trigger makes it current)
  const { data: saved, error } = await supabase
    .from("document_versions")
    .insert({
      document_id: doc.id,
      storage_path: newPath,
      file_name: old.file_name,
      file_size: old.file_size,
      mime_type: old.mime_type,
      change_note: `Restored from v${old.version_no}`,
      uploaded_by: me.id,
    })
    .select("version_no")
    .single();

  if (error || !saved) {
    await removeStoredFile(newPath);
    if (error?.code === "42501") return { ok: false, error: "You can't restore versions on this tender." };
    console.error("restoreVersion insert failed:", error?.code, error?.message);
    return { ok: false, error: "The version wasn't restored. Try again." };
  }

  revalidatePath(`/tenders/${doc.tender_id}`);
  return { ok: true, message: `v${old.version_no} restored as v${saved.version_no}.` };
}

// ---------------------------------------------------------------------
// Delete a document with all its versions (managers and admins)
// ---------------------------------------------------------------------
export async function deleteDocument(documentId: string): Promise<DocumentResult> {
  await requireRole(["admin", "manager"]);
  if (!z.uuid().safeParse(documentId).success) return { ok: false, error: "That document doesn't exist." };

  const supabase = await createClient();

  // Remember the stored files before the rows disappear
  const { data: versions } = await supabase
    .from("document_versions")
    .select("storage_path")
    .eq("document_id", documentId);

  // RLS lets only managers/admins delete documents; versions go with it
  const { data: deleted, error } = await supabase
    .from("documents")
    .delete()
    .eq("id", documentId)
    .select("tender_id, name");

  if (error) {
    console.error("deleteDocument failed:", error.code, error.message);
    return { ok: false, error: "The document wasn't deleted. Try again." };
  }
  if (!deleted || deleted.length === 0) return { ok: false, error: "You can't delete this document." };

  // Files: only the secret-key client may delete from storage
  const paths = (versions ?? []).map((v) => v.storage_path as string);
  if (paths.length > 0 && hasAdminKey()) {
    const { error: storageError } = await createAdminClient().storage.from(DOCUMENTS_BUCKET).remove(paths);
    if (storageError) console.error("deleteDocument storage cleanup failed:", storageError.message);
  }

  revalidatePath(`/tenders/${deleted[0].tender_id}`);
  return { ok: true, message: `${deleted[0].name} deleted.` };
}
