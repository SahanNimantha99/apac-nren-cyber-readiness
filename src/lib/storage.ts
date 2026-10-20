import "server-only";
import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// File storage for evidence uploads and admin-uploaded tool files.
//
//   STORAGE_DRIVER=local     (default) files under ./storage — local dev and the Docker/VM setup
//   STORAGE_DRIVER=supabase  a PRIVATE Supabase Storage bucket — serverless hosting (Vercel)
//
// Files are never served directly: every download goes through an app route
// that checks who is asking, so the bucket must stay private.

/** Largest accepted upload. Vercel rejects request bodies over ~4.5 MB. */
export const MAX_UPLOAD_BYTES = Number(process.env.MAX_UPLOAD_MB ?? 4) * 1024 * 1024;

const LOCAL_ROOT = path.join(process.cwd(), "storage");

let supabase: SupabaseClient | null = null;
function bucket() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY; // server-side only; never expose to the browser
  if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set for STORAGE_DRIVER=supabase");
  supabase ??= createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return supabase.storage.from(process.env.SUPABASE_BUCKET ?? "uploads");
}

const isSupabaseStorage = () => process.env.STORAGE_DRIVER === "supabase";

/** Rejects path tricks: keys are app-generated, like "evidence/<nrenId>/<random>.pdf". */
function safeKey(key: string) {
  if (!/^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/.test(key) || key.includes("..")) throw new Error("Invalid storage key");
  return key;
}

export async function putFile(key: string, data: Buffer, contentType = "application/octet-stream") {
  const k = safeKey(key);
  if (isSupabaseStorage()) {
    const { error } = await bucket().upload(k, data, { contentType, upsert: false });
    if (error) throw new Error(`Upload failed: ${error.message}`);
    return;
  }
  const file = path.join(LOCAL_ROOT, k);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, data);
}

/** The file's bytes, or null if it does not exist. */
export async function getFile(key: string): Promise<Buffer | null> {
  const k = safeKey(key);
  if (isSupabaseStorage()) {
    const { data, error } = await bucket().download(k);
    if (error || !data) return null;
    return Buffer.from(await data.arrayBuffer());
  }
  return readFile(path.join(LOCAL_ROOT, k)).catch(() => null);
}
