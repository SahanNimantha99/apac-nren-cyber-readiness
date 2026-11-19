// Imports the 2026 benchmark survey responses (Google Forms export, .xlsx) as
// each NREN's 2026 baseline.
//
//   npm run import:survey -- <responses.xlsx> [--coding data/private/survey-coding-2026.json] [--dry-run]
//
// Privacy: the respondent email and name columns are never read. Only the NREN
// column, section-0 organisation facts (staff, institutions) and the scored
// answers 1.1–7.2 are used. Keep the responses file and the coding file outside
// the repository (data/private/ is git-ignored).
//
// Rules (Phase 3 Data Collection Plan):
//  - Each answer maps to a level by its exact option wording.
//  - Free-text "Other" answers are mapped with the coding file: { "<answer text>": level }
//    or { "<code>|<answer text>": level } for one question. 0 = deliberately blank.
//    Unmapped answers block the import until resolved (blank ≠ Level 1).
//  - LEARN uses the highest reported level per question, as requested by the project owner.
//    Other duplicate responses use the lower level. Every divergence is recorded.
//  - Built-in free-text coding uses question-specific hashes; source text stays private.
import { codedSurveyAnswer, selectSurveyLevel } from "../src/lib/survey-import-policy";
import { existsSync, readFileSync, mkdirSync, writeFileSync } from "fs";
import { dirname } from "path";
import { createHash } from "node:crypto";
import finalCoding from "./survey-coding-final-2026.json";
import { normalizeSurveyAnswer } from "../src/lib/survey-import-policy";
import ExcelJS from "exceljs";
import { assertWorkbookBank } from "../src/lib/workbook-bank";
import { PrismaClient, type Prisma } from "@prisma/client";
import { DOMAINS, PUBLIC_CHECKS, QUESTION_CODES } from "../src/lib/framework-data";
import { computeAll, getScoringSettings } from "../src/lib/scoring";

const db = new PrismaClient();
const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--") && args[args.indexOf(a) - 1] !== "--coding");
const codingPath = args.includes("--coding") ? args[args.indexOf("--coding") + 1] : "data/private/survey-coding-2026.json";
const dryRun = args.includes("--dry-run");
const YEAR = 2026;

const norm = (s: string) => s.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, " ").trim();
const alnum = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

// Extra ways respondents wrote NREN names in "0.1 NREN name and country".
const ALIASES: Record<string, string[]> = {
  asti: ["advanced science and technology institute", "preginet"],
  nii: ["national institute of informatics", "cinji", "sinet"],
  nren: ["nepal research and education network"],
  bdren: ["bangladesh research and education network"],
  learn: ["lanka education and research network"],
  pern: ["pakistan education and research network", "pern pakistan"],
};

function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((r) => r.text).join("");
    if ("text" in v) return String(v.text);
    if ("result" in v) return String(v.result ?? "");
  }
  return String(v);
}

async function main() {
  if (!file || !existsSync(file)) {
    if (file) console.error(`File not found: ${file}\n`);
    console.error("Usage: npx tsx scripts/import-survey.ts <responses.xlsx> [--coding <coding.json>] [--dry-run]");
    console.error('Example: npx tsx scripts/import-survey.ts "data/private/responses-2026.xlsx" --dry-run');
    process.exit(1);
  }
  const coding: Record<string, number> = existsSync(codingPath) ? JSON.parse(readFileSync(codingPath, "utf8")) : {};
  const codingNorm = new Map(
    Object.entries(coding)
      .filter(([k, v]) => !k.startsWith("_") && typeof v === "number")
      .map(([k, v]) => [norm(k), v]),
  );

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const finalList = !!wb.getWorksheet("3 Survey responses");
  const ws = wb.getWorksheet("3 Survey responses") ?? wb.worksheets[0];
  const headerRow = finalList ? 3 : 1;
  const header = Array.from(ws.getRow(headerRow).values as ExcelJS.CellValue[], cellText);
  const interpretations: object[] = [];
  const reportRows: object[] = [];

  const col = (re: RegExp) => header.findIndex((h) => re.test(h.trim()));
  const nrenCol = col(finalList ? /^Mapped NREN$/ : /^0\.1\b/);
  const staffCol = col(finalList ? /^Staff/ : /^0\.4\b/);
  const instCol = col(finalList ? /^Institutions served$/ : /^0\.5\b/);
  const qCols = new Map<string, number>();
  for (const code of QUESTION_CODES) {
    const i = col(new RegExp(`^${code.replace(".", "\\.")}\\.\\s`));
    if (i < 0) throw new Error(`Question ${code} not found in the header`);
    if (finalList) {
      const q = DOMAINS.flatMap(d => d.questions).find(q => q.code === code)!;
      if (norm(header[i].replace(/^[1-7]\.\d\.\s*/, "")) !== norm(q.text)) throw new Error(`Question wording changed: ${code}`);
    }
    qCols.set(code, i);
  }
  if (nrenCol < 0) throw new Error("Column 0.1 (NREN name) not found");

  const nrens = await db.nren.findMany();
  const matchNren = (text: string) => {
    const t = alnum(text);
    const words = new Set(text.toLowerCase().split(/[^a-z0-9]+/));
    let best: (typeof nrens)[number] | null = null;
    let bestLen = 0;
    for (const n of nrens) {
      const names = [n.fullName, ...(ALIASES[n.slug] ?? [])].map(alnum).filter((x) => x.length > 6);
      for (const nm of names) if (t.includes(nm) && nm.length > bestLen) { best = n; bestLen = nm.length; }
      if (!best && words.has(n.name.toLowerCase())) best = n;
    }
    // Fallback: the respondent wrote only a country that has exactly one NREN (e.g. "Bhutan").
    if (!best) {
      const inCountry = nrens.filter((n) => alnum(n.country) === t);
      if (inCountry.length === 1) best = inCountry[0];
    }
    return best;
  };

  const questions = DOMAINS.flatMap((d) => d.questions);
  type Resp = { levels: Map<string, number>; reasons: Map<string, string>; staff?: string; inst?: string };
  const byNren = new Map<string, Resp[]>();
  const unmapped: string[] = [];
  const unmatchedRows: string[] = [];

  ws.eachRow((row, idx) => {
    if (idx <= headerRow) return;
    const v = row.values as ExcelJS.CellValue[];
    const answered = [...qCols.values()].filter((c) => cellText(v[c]).trim()).length;
    if (answered < 5) return; // notes rows or empty responses
    const nren = matchNren(cellText(v[nrenCol]));
    if (!nren) { unmatchedRows.push(`row ${idx}: "${cellText(v[nrenCol]).trim().slice(0, 80)}"`); return; }
    const levels = new Map<string, number>();
    const reasons = new Map<string, string>();
    for (const [code, c] of qCols) {
      const ans = cellText(v[c]).trim();
      if (!ans) continue;
      const q = questions.find((x) => x.code === code)!;
      const opt = q.options.find((o) => norm(o.label) === norm(ans));
      // Coding keys: "<code>|<answer>" (one question) takes precedence over "<answer>" (any question).
      const key = createHash("sha256").update(`${nren.slug}|${code}|${normalizeSurveyAnswer(ans)}`).digest("hex");
      const decision = finalList ? (finalCoding as Record<string, {level:number; reason:string; uncertainty:string}>)[key] : undefined;
      const coded = decision ?? codedSurveyAnswer(code, ans);
      const level = opt?.level ?? codingNorm.get(norm(`${code}|${ans}`)) ?? codingNorm.get(norm(ans)) ?? coded?.level;
      if (!opt && level !== undefined) {
        const reason = coded && level === coded.level ? coded.reason : "Private coding-file assignment.";
        reasons.set(code, reason + (decision ? ` Uncertainty: ${decision.uncertainty}` : ""));
        interpretations.push({nren:nren.name, row:idx, question:code, originalResponse:ans, assignedLevel:level || null, reason, uncertainty:decision?.uncertainty ?? "Original Release 3 coding retained."});
      }
      if (level && Number.isInteger(level) && level >= 1 && level <= 5) levels.set(code, level);
      else if (level !== 0) unmapped.push(`${nren.name} ${code}: "${ans.slice(0, 400)}"`); // 0 = coded as blank on purpose
    }
    const list = byNren.get(nren.id) ?? [];
    list.push({ levels, reasons, staff: cellText(v[staffCol]).trim() || undefined, inst: cellText(v[instCol]).trim() || undefined });
    byNren.set(nren.id, list);
  });

  const existingRound = await db.round.findUnique({ where: { year: YEAR } });
  const writes: ((tx: Prisma.TransactionClient) => Promise<void>)[] = [];
  const incomplete: string[] = [];
  const scoring = await getScoringSettings();
  console.log(`\n${byNren.size} NRENs from ${[...byNren.values()].reduce((s, l) => s + l.length, 0)} responses\n`);

  for (const [nrenId, resps] of byNren) {
    const nren = nrens.find((n) => n.id === nrenId)!;
    const checks = await db.verificationCheck.findMany({ where: { nrenId } });
    const answers: { questionCode: string; level: number; note: string; verified: boolean }[] = [];
    const divergent: string[] = [];

    for (const code of QUESTION_CODES) {
      const ls = resps.map((r) => r.levels.get(code)).filter((l): l is number => !!l);
      if (!ls.length) continue;
      const level = selectSurveyLevel(nren.slug, ls)!;
      const div = new Set(ls).size > 1;
      if (div) divergent.push(`${code} (${ls.join(" vs ")})`);
      // Verified when the public check passed and supports at least this level.
      const q = questions.find((x) => x.code === code)!;
      const keys = code === "7.1" ? ["FIRST", "APCERT"] : q.checkKey ? [q.checkKey] : [];
      const supported = keys.some((k) => {
        const c = checks.find((x) => x.checkKey === k && x.result === "PASS");
        const sig = Number(c?.signal?.match(/Level (\d)/)?.[1] ?? 0);
        return c && sig >= level;
      });
      answers.push({
        questionCode: code,
        level,
        verified: supported && !!PUBLIC_CHECKS[keys[0] ?? ""],
        note: [div
          ? `2026 survey: different reported levels (${ls.join(", ")}). ${nren.slug === "learn" ? "Highest reported level selected per project-owner instruction" : "Lowest reported level selected"}.`
          : "2026 survey",
          ...resps.flatMap((r, i) => r.reasons.has(code) ? [`Response ${i + 1}: coded level ${r.levels.get(code)}. ${r.reasons.get(code)}`] : [])].join(" "),
      });
    }

    const result = computeAll(answers, scoring.weights, scoring.aggregation);
    const doms = DOMAINS.map((d) => `${d.key} ${(result.domains[d.key]?.toFixed(1) ?? "n/a")}`).join("  ");
    console.log(`${nren.name.padEnd(9)} ${String(resps.length)} resp  index ${(result.overall?.toFixed(1) ?? "n/a").padStart(5)}  ${doms}${divergent.length ? `\n          divergent: ${divergent.join(", ")}` : ""}`);
    if (result.overall === null) { incomplete.push(nren.name); continue; }
    const previous = existingRound ? await db.submission.findUnique({where:{nrenId_roundId:{nrenId,roundId:existingRound.id}},include:{answers:true}}) : null;
    const previousScore = existingRound ? await db.scoreRecord.findUnique({where:{nrenId_roundId:{nrenId,roundId:existingRound.id}}}) : null;
    // The final data list extends the baseline. Never replace existing results, reviews or consent.
    if (finalList && (previous || previousScore)) {
      if (!previous || previous.status !== "APPROVED" || !previousScore) {
        throw new Error(`${nren.name}: an existing incomplete or pending record needs investigation; no records imported. This importer never overwrites portal records.`);
      }
      reportRows.push({nren:nren.name, action:"preserved", overall:previousScore.overall, domains:JSON.parse(previousScore.domainScores), workbookOverall:result.overall, answers:previous.answers.length});
      console.log("          Existing approved result preserved.");
      continue;
    }
    reportRows.push({nren:nren.name, action:"new baseline", overall:result.overall, domains:result.domains, answers:answers.length});
    if (dryRun) continue;
    const overall = result.overall;
    writes.push(async (tx) => {
      const old = await tx.submission.findUnique({where:{nrenId_roundId:{nrenId,roundId:existingRound?.id ?? ""}},include:{answers:true}});
      const oldScore = existingRound ? await tx.scoreRecord.findUnique({where:{nrenId_roundId:{nrenId,roundId:existingRound.id}}}) : null;
      if ((finalList && (old || oldScore)) || oldScore?.published || (old && (old.submittedBy || old.reviewedBy || old.status !== "APPROVED" || old.answers.some(a => !a.evidenceNote?.startsWith("2026 survey") || a.evidenceFile || a.evidenceLink))) || (oldScore && oldScore.source !== "BASELINE_2026")) {
        throw new Error(`Import refused for ${nren.name}: existing published or portal-reviewed data must not be overwritten.`);
      }
      const round = await tx.round.upsert({ where: { year: YEAR }, update: {}, create: { year: YEAR, status: "CLOSED", isBaseline: true } });

      const staff = resps.find((r) => r.staff)?.staff;
      const inst = resps.find((r) => r.inst)?.inst;
      await tx.nren.update({ where: { id: nrenId }, data: { staffCount: staff ?? undefined, institutions: inst ?? undefined } });

      const sub = await tx.submission.upsert({
        where: { nrenId_roundId: { nrenId, roundId: round.id } },
        create: { nrenId, roundId: round.id, status: "APPROVED", submittedAt: new Date(), reviewedAt: new Date(), reviewNote: divergent.length ? `Divergent respondent answers: ${divergent.join(", ")}` : null },
        update: { status: "APPROVED", reviewNote: divergent.length ? `Divergent respondent answers: ${divergent.join(", ")}` : null },
      });
      await tx.answer.deleteMany({ where: { submissionId: sub.id } });
      await tx.answer.createMany({
        data: answers.map((a) => ({ submissionId: sub.id, questionCode: a.questionCode, level: a.level, verified: a.verified, evidenceNote: a.note })),
      });
      const data = { overall, domainScores: JSON.stringify(result.domains), recommendations: JSON.stringify(result.recommendations) };
      await tx.scoreRecord.upsert({
        where: { nrenId_roundId: { nrenId, roundId: round.id } },
        create: { ...data, nrenId, roundId: round.id, source: "BASELINE_2026", published: round.status === "PUBLISHED" },
        update: data,
      });
      await tx.auditLog.create({ data: { action: "survey.imported", target: `${nren.name} ${YEAR}`, detail: JSON.stringify({ respondents: resps.length, overall: result.overall, divergent }) } });
    });
  }

  if (unmatchedRows.length) console.log(`\n⚠ NREN names that matched no NREN (add the NREN in Admin → NRENs, or an alias in ALIASES):\n   ${unmatchedRows.join("\n   ")}`);
  if (unmapped.length) {
    console.log(`\n⚠ ${unmapped.length} answers did not match an option and were left blank. Add them to ${codingPath} as { "<answer>": level }:`);
    for (const u of unmapped) console.log("   " + u);
  }
  if (!dryRun) {
    if (unmatchedRows.length || unmapped.length) throw new Error("No records imported: resolve all unmatched NRENs and answers first.");
    if (!byNren.size) throw new Error("No survey responses found; nothing imported.");
    if (incomplete.length) throw new Error(`No records imported: these NRENs lack a scored answer in every domain: ${incomplete.join(", ")}. Resolve the unmatched answers and rerun the dry run.`);
    await db.$transaction(async (tx) => {
      await assertWorkbookBank(tx, YEAR);
      for (const write of writes) await write(tx);
    }, { isolationLevel: "Serializable", timeout: 120000 });
  }
  if (dryRun && (!byNren.size || unmatchedRows.length || unmapped.length || incomplete.length)) process.exitCode = 1;
  const reportPath = "data/private/survey-import-report-2026.json";
  mkdirSync(dirname(reportPath), {recursive:true});
  writeFileSync(reportPath, JSON.stringify({dryRun, format:finalList ? "Final data list" : "Original Forms export", respondents:byNren.size, responses:[...byNren.values()].reduce((s,l)=>s+l.length,0), records:reportRows, interpretations, incomplete, unmapped, unmatchedRows}, null, 2), {mode:0o600});
  console.log(`Private report: ${reportPath}`);
  console.log(dryRun ? "\nDry run: database unchanged." : `\nImported. Scores are ${existingRound?.status === "PUBLISHED" ? "public" : "not public yet: publish the 2026 round in Admin → Rounds"}.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
