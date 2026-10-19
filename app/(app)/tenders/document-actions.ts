// =====================================================================
//  app/(app)/tenders/document-actions.ts
//  Server Actions for tender documents.
//
//  HOW AN UPLOAD WORKS
//    1. The browser uploads the file STRAIGHT to Supabase Storage (not
//       through Vercel, which can't accept requests over 4.5 MB). The
//       storage policy checks the person may edit that tender.
//    2. The browser then calls recordUpload() below, which checks
//       everything again and saves the document + version rows.
//       Version numbers are assigned by a database trigger.
//
//  deleteDocument(): managers and admins only. Removes the document,
//  all its versions, and the stored files.
// =====================================================================
"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasAdminKey } from "@/lib/supabase/admin";
import { ALLOWED_EXTENSIONS, DOCUMENTS_BUCKET, fileExtension, MAX_UPLOAD_BYTES } from "@/lib/documents";

export type DocumentResult = { ok: true; message: string } | { ok: false; error: string };

const UploadSchema = z.object({
  tenderId: z.uuid(),
  documentId: z.uuid(),
  name: z.string().trim().min(2, "Give the document a name.").max(200, "Keep the name under 200 characters."),
  category: z.enum(["rfp", "proposal", "pricing", "legal", "other"]),
  storagePath: z.string().max(500),
  fileName: z.string().min(1).max(255),
  fileSize: z.number().int().positive().max(MAX_UPLOAD_BYTES, "That file is too large."),
  mimeType: z.string().max(150),
  changeNote: z.string().trim().max(500).transform((v) => (v === "" ? null : v)),
});

export type UploadInput = z.input<typeof UploadSchema>;

// Remove a stored file (used when saving the rows fails afterwards)
async function removeStoredFile(path: string) {
  if (!hasAdminKey()) return;
  await createAdminClient().storage.from(DOCUMENTS_BUCKET).remove([path]);
}

// ---------------------------------------------------------------------
// Save a NEW document after its first file was uploaded
// ---------------------------------------------------------------------
export async function recordUpload(input: UploadInput): Promise<DocumentResult> {
  const me = await requireRole(["admin", "manager", "member"]);

  const parsed = UploadSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "That upload isn't valid." };
  const v = parsed.data;

  // The file must sit in this tender + document's folder, with an allowed type
  if (!v.storagePath.startsWith(`${v.tenderId}/${v.documentId}/`) || !ALLOWED_EXTENSIONS.includes(fileExtension(v.fileName))) {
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
