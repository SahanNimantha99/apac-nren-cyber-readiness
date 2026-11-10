// Opt-in integration test. NEVER point this at the application database.
// Set SURVEY_TEST_FILE to the original private 2026 Excel export.
import assert from "node:assert/strict";
import test from "node:test";
import { PrismaClient } from "@prisma/client";
import { spawnSync } from "node:child_process";
import ExcelJS from "exceljs";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import nrens from "../prisma/data/nrens-2026.json";
import { upgradeWorkbook } from "../src/lib/workbook-upgrade";
import { computeAll } from "../src/lib/scoring-core";
import { codedSurveyAnswer } from "../src/lib/survey-import-policy";

const source = process.env.SURVEY_TEST_FILE;
test("original survey: 10 responses, 9 NRENs, all answers, repeat safety and transactional protection", {skip: !source}, async () => {
  if(new URL(process.env.DATABASE_URL ?? "postgresql://localhost/missing").pathname !== "/nren_workbook_test") throw Error("This test resets nren_workbook_test ONLY.");
  const db = new PrismaClient();
  const temp = mkdtempSync(join(tmpdir(), "survey-import-test-"));
  const run = (file:string, dry=false) => spawnSync(process.execPath, ["--import", "tsx", "scripts/import-survey.ts", file, "--coding", join(temp,"no-overrides.json"), ...(dry?["--dry-run"]:[])], {encoding:"utf8", env:process.env});
  const counts = async () => ({answers:await db.answer.count(), submissions:await db.submission.count(), scores:await db.scoreRecord.count(), audit:await db.auditLog.count()});
  try {
    await db.$executeRawUnsafe('TRUNCATE "AuditLog", "Answer", "Submission", "ScoreRecord", "VerificationCheck", "User", "Nren", "Question", "Domain", "Round", "Setting" CASCADE');
    const round = await db.round.create({data:{year:2026,status:"CLOSED",isBaseline:true}});
    await upgradeWorkbook(db, {}, true);
    for (const [i,n] of nrens.entries()) await db.nren.create({data:{slug:n.slug,name:n.name,fullName:n.fullName,country:n.country,anonLabel:`NREN ${String.fromCharCode(65+i)}`,consent:"ANONYMISED"}});
    assert.equal(await db.nren.count(),27);
    const before=await counts(); const dry=run(source!,true);
    assert.equal(dry.status,0,dry.stderr); assert.match(dry.stdout,/9 NRENs from 10 responses/);
    assert.deepEqual(await counts(),before);
    const result=run(source!); assert.equal(result.status,0,result.stderr);
    assert.deepEqual(await counts(),{answers:171,submissions:9,scores:9,audit:before.audit+9});
    assert.equal(await db.scoreRecord.count({where:{published:true}}),0);
    assert.equal(await db.nren.count({where:{submissions:{none:{}}}}),18);
    const subs=await db.submission.findMany({include:{answers:true,nren:true}});
    for(const sub of subs) {
      assert.equal(sub.answers.length,19);
      const score=await db.scoreRecord.findUniqueOrThrow({where:{nrenId_roundId:{nrenId:sub.nrenId,roundId:round.id}}});
      assert.ok(Math.abs(score.overall-computeAll(sub.answers).overall!) < 1e-10);
      assert.ok(sub.answers.every(a=>a.evidenceNote?.startsWith("2026 survey")));
    }
    const learn=subs.find(s=>s.nren.slug==="learn")!;
    // Original duplicate selections differ in these three questions.
    for(const [code,level] of [["3.2",3],["6.3",3],["7.1",2]] as const) {
      const a=learn.answers.find(a=>a.questionCode===code)!;
      assert.equal(a.level,level,`LEARN ${code}`);
      assert.match(a.evidenceNote!,/Highest reported level/);
    }
    // Verify all original free-text decisions resolve using question-specific keys.
    const wb=new ExcelJS.Workbook(); await wb.xlsx.readFile(source!); const ws=wb.worksheets[0];
    const headers=ws.getRow(1).values as ExcelJS.CellValue[];
    let coded=0;
    ws.eachRow((row,index)=>{if(index===1)return; row.eachCell((cell,col)=>{
      const code=String(headers[col]??"").match(/^([1-7]\.\d)\.\s/)?.[1];
      if(!code)return; const decision=codedSurveyAnswer(code,String(cell.value??""));
      if(decision){coded++;assert.equal(codedSurveyAnswer("unknown",String(cell.value)),undefined);}
    });});
    assert.equal(coded,13);
    const repeated=run(source!); assert.equal(repeated.status,0,repeated.stderr);
    assert.equal(await db.answer.count(),171);assert.equal(await db.scoreRecord.count(),9);
    // An unrecognised answer must reject the ENTIRE import, including known rows.
    const col=headers.findIndex(h=>String(h??"").startsWith("1.1."));
    ws.getRow(2).getCell(col).value="A new unsupported synthetic answer";
    const altered=join(temp,"altered.xlsx");await wb.xlsx.writeFile(altered);
    const beforeReject=await counts();assert.notEqual(run(altered,true).status,0);assert.notEqual(run(altered).status,0);
    assert.deepEqual(await counts(),beforeReject);
    // Existing portal reviews and published data are never silently overwritten.
    await db.submission.update({where:{id:learn.id},data:{reviewedBy:"synthetic-reviewer"}});
    assert.notEqual(run(source!).status,0);assert.deepEqual(await counts(),beforeReject);
    await db.submission.update({where:{id:learn.id},data:{reviewedBy:null}});
    await db.scoreRecord.updateMany({data:{published:true}});
    assert.notEqual(run(source!).status,0);assert.deepEqual(await counts(),beforeReject);
    await db.round.update({where:{id:round.id},data:{status:"PUBLISHED"}});
    // Stable fixtures for the optional browser test, preserving anonymous defaults.
    await db.nren.update({where:{slug:"learn"},data:{consent:"NAMED"}});
    await db.nren.update({where:{slug:"aarnet"},data:{consent:"NAMED"}});
    console.log("Original survey imported and checked: 9 scores / 171 answers / 18 nonrespondents.");
  } finally {await db.$disconnect();rmSync(temp,{recursive:true,force:true});}
});
