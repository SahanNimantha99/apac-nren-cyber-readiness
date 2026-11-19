import "server-only";
import { randomBytes } from "crypto";
import path from "path";
import { db } from "./db";
import { MAX_UPLOAD_BYTES, putFile } from "./storage";
import { assertWorkbookBank } from "./workbook-bank";
import type { Option } from "./framework-data";

export async function openRound() {
  return db.round.findFirst({ where: { status: "OPEN" }, orderBy: { year: "desc" } });
}

/** Questions for a year; falls back to the most recent earlier year's set. */
export async function questionsFor(year: number) {
  await assertWorkbookBank(db, year);
  let qs = await db.question.findMany({ where: { year }, include: { domain: true }, orderBy: [{ domain: { order: "asc" } }, { order: "asc" }] });
  if (!qs.length) {
    const latest = await db.question.findFirst({ where: { year: { lt: year } }, orderBy: { year: "desc" } });
    if (latest) qs = await db.question.findMany({ where: { year: latest.year }, include: { domain: true }, orderBy: [{ domain: { order: "asc" } }, { order: "asc" }] });
  }
  return qs.map((q) => ({ ...q, opts: JSON.parse(q.options) as Option[] }));
}

/** The NREN's most recent approved submission before the given year (last year's answers). */
export async function previousApproved(nrenId: string, beforeYear: number) {
  return db.submission.findFirst({
    where: { nrenId, status: "APPROVED", round: { year: { lt: beforeYear } } },
    include: { answers: true, round: true },
    orderBy: { round: { year: "desc" } },
  });
}

export async function latestScore(nrenId: string, beforeYear?: number) {
  return db.scoreRecord.findFirst({
    where: { nrenId, round: beforeYear ? { year: { lt: beforeYear } } : undefined },
    include: { round: true },
    orderBy: { round: { year: "desc" } },
  });
}

// Evidence files are private: stored via src/lib/storage.ts and served only through an access-checked route.
const ALLOWED: Record<string, string> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".txt": "text/plain",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".csv": "text/csv",
};

export const evidenceKey = (nrenId: string, stored: string) => `evidence/${nrenId}/${path.basename(stored)}`;

export async function saveEvidence(nrenId: string, file: File) {
  const ext = path.extname(file.name).toLowerCase();
  if (!ALLOWED[ext]) throw new Error(`File type ${ext || "(none)"} is not allowed. Use PDF, image, text, DOCX, XLSX or CSV.`);
  if (file.size > MAX_UPLOAD_BYTES) throw new Error(`Evidence files must be ${MAX_UPLOAD_BYTES / 1024 / 1024} MB or smaller. For larger documents, add a link instead.`);
  const stored = `${randomBytes(16).toString("hex")}${ext}`;
  await putFile(evidenceKey(nrenId, stored), Buffer.from(await file.arrayBuffer()));
  return { stored, original: file.name.slice(0, 200) };
}
