import "server-only";
import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";

// File storage for evidence uploads and admin-uploaded tool files.
// Files live under ./storage (a Docker volume in production; back it up).
// They are never served directly: every download goes through an app route
// that checks who is asking.

/** Largest accepted upload per file. */
export const MAX_UPLOAD_BYTES = Number(process.env.MAX_UPLOAD_MB ?? 10) * 1024 * 1024;

const ROOT = path.join(process.cwd(), "storage");

/** Rejects path tricks: keys are app-generated, like "evidence/<nrenId>/<random>.pdf". */
function safePath(key: string) {
  if (!/^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/.test(key) || key.includes("..")) throw new Error("Invalid storage key");
  return path.join(ROOT, key);
}

export async function putFile(key: string, data: Buffer) {
  const file = safePath(key);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, data, { flag: "wx" }); // never overwrite an existing file
}

/** The file's bytes, or null if it does not exist. */
export async function getFile(key: string): Promise<Buffer | null> {
  return readFile(safePath(key)).catch(() => null);
}
