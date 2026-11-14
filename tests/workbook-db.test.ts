// Destructive fixture setup ONLY in the explicitly named disposable test database.
import assert from "node:assert/strict";
import test from "node:test";
import ExcelJS from "exceljs";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";
import { DOMAINS, QUESTION_CODES } from "../src/lib/framework-data";
import { upgradeWorkbook } from "../src/lib/workbook-upgrade";
import { assertWorkbookBank } from "../src/lib/workbook-bank";

const url = new URL(process.env.DATABASE_URL ?? "postgresql://localhost/missing");
if (url.pathname !== "/nren_workbook_test") throw new Error("Use a disposable database named nren_workbook_test. This test resets that database's application records.");
const db = new PrismaClient();
test("PostgreSQL upgrade: dry-run, conflict rollback, exact remapping, explicit review, scores, privacy, idempotence", async () => {
  try {
    await db.$executeRawUnsafe('TRUNCATE "AuditLog", "Answer", "Submission", "ScoreRecord", "VerificationCheck", "User", "Nren", "Question", "Domain", "Round", "Setting" CASCADE');
    const baseline = await db.round.create({ data: { year: 2026, status: "PUBLISHED", isBaseline: true } });
    await db.round.create({ data: { year: 2027, status: "OPEN" } });
    const empty = await upgradeWorkbook(db);
    assert.equal(empty.applied, false); assert.equal(await db.question.count(), 0);
    const installed = await upgradeWorkbook(db, {}, true);
    assert.equal(installed.applied, true); assert.equal(await db.question.count(), 38);
    await assertWorkbookBank(db, 2026);
    const nren = await db.nren.create({ data: { id: "fixture-nren", slug: "fixture-nren", name: "Fixture NREN", fullName: "Synthetic test NREN", country: "Test", anonLabel: "NREN A", consent: "NAMED" } });
    for (let i = 2; i <= 27; i++) await db.nren.create({ data: { slug: `fixture-${i}`, name: `FTEST${i}`, fullName: "Synthetic test NREN", country: "Test", anonLabel: `Test anonymous ${i}`, consent: "ANONYMISED" } });
    const sub = await db.submission.create({ data: { id: "fixture-baseline", nrenId: nren.id, roundId: baseline.id, status: "APPROVED", answers: { create: QUESTION_CODES.map((questionCode) => ({ questionCode, level: 3, verified: true, evidenceNote: "Synthetic baseline evidence" })) } }, include: { answers: true } });
    await db.scoreRecord.create({ data: { nrenId: nren.id, roundId: baseline.id, overall: 50, domainScores: "{}", published: true } });
    // Legacy yearly-drill answer now belongs at level 4, not level 3.
    const drills = DOMAINS[6].questions[1].options.map((o) => ({ ...o, label: o.level === 3 ? "We take part in regional drills every year" : o.label }));
    await db.question.update({ where: { code_year: { code: "7.2", year: 2026 } }, data: { options: JSON.stringify(drills) } });
    // Ambiguous legacy NOC answer must not be guessed.
    const oldLabel = "Network engineers monitor 24/7 rather than a formal NOC";
    const noc = DOMAINS[1].questions[2].options.map((o) => ({ ...o, label: o.level === 3 ? oldLabel : o.label }));
    await db.question.update({ where: { code_year: { code: "2.3", year: 2026 } }, data: { options: JSON.stringify(noc) } });
    await assert.rejects(() => assertWorkbookBank(db, 2026));
    const blocked = await upgradeWorkbook(db, {}, true);
    assert.equal(blocked.applied, false); assert.ok(blocked.conflicts.length);
    assert.equal((await db.scoreRecord.findFirstOrThrow()).overall, 50);
    assert.equal((await db.answer.findFirstOrThrow({ where: { submissionId: sub.id, questionCode: "7.2" } })).level, 3);
    const nocId = sub.answers.find((a) => a.questionCode === "2.3")!.id;
    const resolved = await upgradeWorkbook(db, { [nocId]: { oldLevel: 3, oldLabel, level: 3 } }, true);
    assert.equal(resolved.applied, true);
    const score = await db.scoreRecord.findFirstOrThrow();
    assert.ok(Math.abs(score.overall - (60 + 10 / 7)) < 1e-10);
    assert.equal(score.published, true);
    const reviewed = await db.answer.findUniqueOrThrow({ where: { id: nocId } });
    assert.equal(reviewed.verified, false); assert.equal(reviewed.evidenceNote, "Synthetic baseline evidence");
    const drill = await db.answer.findFirstOrThrow({ where: { submissionId: sub.id, questionCode: "7.2" } });
    assert.equal(drill.level, 4); assert.equal(drill.verified, false);
    assert.equal((await db.submission.findUniqueOrThrow({ where: { id: sub.id } })).status, "APPROVED");
    await assertWorkbookBank(db, 2026);
    const again = await upgradeWorkbook(db, {}, true);
    assert.equal(again.applied, true); assert.equal(again.answersRemappedOrReviewed, 0);
    assert.equal((await db.scoreRecord.findFirstOrThrow()).overall, score.overall);
    assert.equal(await db.nren.count(), 27);
    // A partial approved submission must fail without altering any previous score.
    const partialNren = await db.nren.findUniqueOrThrow({ where: { slug: "fixture-2" } });
    const partial = await db.submission.create({ data: { nrenId: partialNren.id, roundId: baseline.id, status: "APPROVED", answers: { create: { questionCode: "1.1", level: 5 } } } });
    const partialReport = await upgradeWorkbook(db, {}, true);
    assert.equal(partialReport.applied, false);
    assert.ok(partialReport.conflicts.some((c) => c.submissionId === partial.id));
    assert.equal(await db.scoreRecord.count(), 1);
    await db.submission.delete({ where: { id: partial.id } });
    // Exercise the actual Excel import CLI, including its no-write dry run.
    const temporary = mkdtempSync(join(tmpdir(), "nren-workbook-import-"));
    try {
      const wb = new ExcelJS.Workbook(); const sheet = wb.addWorksheet("Responses");
      sheet.addRow(["0.1 NREN name and country", "0.4 Staff", "0.5 Institutions", ...DOMAINS.flatMap((d) => d.questions.map((q) => `${q.code}. ${q.text}`))]);
      sheet.addRow(["FTEST3", "1", "1", ...DOMAINS.flatMap((d) => d.questions.map((q) => q.options[2].label))]);
      const file = join(temporary, "synthetic-survey.xlsx"); await wb.xlsx.writeFile(file);
      const before = { answers: await db.answer.count(), submissions: await db.submission.count(), scores: await db.scoreRecord.count(), audit: await db.auditLog.count() };
      const dry = spawnSync(process.execPath, ["--import", "tsx", "scripts/import-survey.ts", file, "--dry-run"], { encoding: "utf8", env: process.env });
      assert.equal(dry.status, 0, dry.stderr); assert.ok(dry.stdout.includes("Dry run: database unchanged"));
      assert.deepEqual({ answers: await db.answer.count(), submissions: await db.submission.count(), scores: await db.scoreRecord.count(), audit: await db.auditLog.count() }, before);
      const imported = spawnSync(process.execPath, ["--import", "tsx", "scripts/import-survey.ts", file], { encoding: "utf8", env: process.env });
      assert.equal(imported.status, 0, imported.stderr);
      const importedScore = await db.scoreRecord.findFirstOrThrow({ where: { nren: { slug: "fixture-3" } } });
      assert.equal(importedScore.overall, 60);
      // A missing domain prevents ALL writes, including otherwise complete rows.
      sheet.addRow(["FTEST4", "1", "1", ...DOMAINS.flatMap((d) => d.questions.map((q) => d.key === "COORD" ? "" : q.options[2].label))]);
      await wb.xlsx.writeFile(file);
      const beforeReject = await db.auditLog.count();
      const rejected = spawnSync(process.execPath, ["--import", "tsx", "scripts/import-survey.ts", file], { encoding: "utf8", env: process.env });
      assert.notEqual(rejected.status, 0);
      assert.equal(await db.auditLog.count(), beforeReject);
      assert.equal(await db.submission.count({ where: { nren: { slug: "fixture-4" } } }), 0);
    } finally { rmSync(temporary, { recursive: true, force: true }); }
    // Synthetic accounts for the browser workflow. No email is delivered in tests.
    for (const role of ["ADMIN", "EDITOR", "APPROVER"]) await db.user.create({ data: { id: `fixture-${role.toLowerCase()}`, email: `${role.toLowerCase()}@example.invalid`, name: `Test ${role}`, passwordHash: "not-a-login-password", role, status: "ACTIVE", nrenId: role === "ADMIN" ? null : nren.id } });
  } finally { await db.$disconnect(); }
});
