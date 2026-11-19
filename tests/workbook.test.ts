import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import ExcelJS from "exceljs";
import { DOMAINS, QUESTION_CODES, domainOf } from "../src/lib/framework-data";
import { computeAll, domainScores, overallLevel, weakestDomains } from "../src/lib/scoring-core";
import { resolveWorkbookAnswer } from "../src/lib/workbook-upgrade";

const all = (level: number) => QUESTION_CODES.map((questionCode) => ({ questionCode, level }));
const close = (a: number | null, b: number) => { assert.notEqual(a, null); assert.ok(Math.abs(a! - b) < 1e-10, `${a} != ${b}`); };

test("all 19 questions, 95 labels, domain names and option positions exactly match the shipped workbook", async () => {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile("public/tool-downloads/cybersecurity-self-assessment-workbook.xlsx");
  const questions = DOMAINS.flatMap((d) => d.questions.map((q) => ({ ...q, domain: d.name })));
  assert.equal(questions.length, 19);
  for (const [i, q] of questions.entries()) {
    const row = wb.getWorksheet("Questions")!.getRow(i + 5);
    assert.equal(q.code, String(row.getCell(1).value));
    assert.equal(q.domain, row.getCell(2).value);
    assert.equal(q.text, row.getCell(3).value);
    const options = wb.getWorksheet("Options")!.getRow(i + 5);
    assert.equal(q.options.length, 5);
    q.options.forEach((o, j) => { assert.equal(o.level, j + 1); assert.equal(o.label, options.getCell(j + 2).value); });
  }
  assert.equal(wb.getWorksheet("Scores")!.getCell("D13").formula, 'IF(COUNT(D5:D11)<7,"n/a",AVERAGE(E5:E11))');
  assert.equal(wb.getWorksheet("Scores")!.getCell("E5").formula, 'IF(D5="","",D5*20)');
});
test("levels 1–5 give 20,40,60,80,100 with matching maturity labels", () => {
  for (let l = 1; l <= 5; l++) { close(computeAll(all(l)).overall, l * 20); assert.equal(overallLevel(l * 20).level, l); }
});
test("blank or incomplete domain coverage has no overall and invents no Level 1", () => {
  assert.deepEqual(computeAll([]), { domains: {}, overall: null, recommendations: [] });
  const partial = computeAll([{ questionCode: "1.1", level: 3 }]);
  assert.deepEqual(partial.domains, { GOV: 3 }); assert.equal(partial.overall, null);
  assert.equal(weakestDomains(partial.domains).length, 1);
});
test("one answer per domain is enough; blanks within a domain are excluded", () => {
  const partial = DOMAINS.map((d) => ({ questionCode: d.questions[0].code, level: 3 }));
  close(computeAll(partial).overall, 60);
});
test("equal domain weights, unrounded fractional means, settings cannot override workbook", () => {
  const input = all(3).map((a) => a.questionCode === "1.1" ? { ...a, level: 2 } : a.questionCode.startsWith("4.") ? { ...a, level: 5 } : a);
  const expected = ((8 / 3) + 3 + 3 + 5 + 3 + 3 + 3) / 7 * 20;
  close(computeAll(input).overall, expected);
  close(computeAll(input, { GOV: 99, RDS: 0 }, "geometric").overall, expected);
  assert.equal(domainScores(input).GOV, 8 / 3);
});
test("invalid codes, non-integer levels, unknown and blank values cannot score", () => {
  assert.equal(domainOf("1.99"), undefined);
  assert.deepEqual(domainScores([{ questionCode: "1.99", level: 5 }, ...[0, 6, 2.5, NaN, Infinity].map((level) => ({ questionCode: "1.1", level }))]), {});
});
test("verification metadata never awards extra points", () => {
  assert.deepEqual(computeAll(all(3).map((a) => ({ ...a, verified: true }))), computeAll(all(3).map((a) => ({ ...a, verified: false }))));
});
test("yearly increases and decreases are recalculated without mutating last year", () => {
  const previous = all(3); const before = computeAll(previous);
  const next = previous.map((a) => a.questionCode === "1.1" ? { ...a, level: 4 } : a);
  close(computeAll(next).overall, 60 + 20 / 21);
  close(before.overall, 60); close(computeAll(previous).overall, 60);
  close(computeAll(previous.map((a) => a.questionCode === "4.1" ? { ...a, level: 2 } : a)).overall, 60 - 10 / 7);
});
test("migration follows exact statement meaning across positions", () => {
  const label = "One person handles monitoring informally alongside other duties";
  assert.equal(resolveWorkbookAnswer("2.3", 1, [{ level: 1, label }]).level, 2);
  assert.equal(resolveWorkbookAnswer("7.2", 3, [{ level: 3, label: "We take part in regional drills every year" }]).level, 4);
});
test("ambiguous, missing and stale historical mappings are blocked", () => {
  const old = [{ level: 2, label: "Network engineers monitor 24/7 rather than a formal NOC" }];
  assert.ok(resolveWorkbookAnswer("2.3", 2, old).error);
  assert.equal(resolveWorkbookAnswer("2.3", 2, old, { oldLevel: 2, oldLabel: old[0].label, level: 3 }).level, 3);
  assert.ok(resolveWorkbookAnswer("2.3", 2, old, { oldLevel: 1, oldLabel: old[0].label, level: 3 }).error);
  assert.ok(resolveWorkbookAnswer("2.3", 2, old, { oldLevel: 2, oldLabel: old[0].label, level: 0 }).error);
  assert.ok(resolveWorkbookAnswer("2.3", 2, []).error);
});
test("weakest-domain ties stay in workbook order", () => { assert.deepEqual(weakestDomains(domainScores(all(3))).map((d) => d.key), ["GOV", "MON", "IR"]); });

test("registry comparison uses the same final option levels", () => {
  const options = JSON.parse(readFileSync("services/registry-checker/survey-options.json", "utf8"));
  for (const d of DOMAINS) for (const q of d.questions) assert.deepEqual(options[q.code], q.options.map((o) => o.label));
});
