// Uses ONLY a disposable nren_workbook_test database. Run original survey test first.
import assert from "node:assert/strict";
import test from "node:test";
import { PrismaClient } from "@prisma/client";
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { computeAll } from "../src/lib/scoring-core";
import { publishedScores, regionalAverage } from "../src/lib/public-data";
import { registryComparison } from "../src/lib/registry-comparison";
import ExcelJS from "exceljs";
import { DOMAINS } from "../src/lib/framework-data";
import { normalizeSurveyAnswer } from "../src/lib/survey-import-policy";
import { db as shared } from "../src/lib/db";
const file=process.env.SURVEY_FINAL_FILE;
test("expanded historical baseline preserves nine, adds six, publishes automatically and is idempotent",{skip:!file},async()=>{
 if(new URL(process.env.DATABASE_URL!).pathname!=="/nren_workbook_test")throw Error("Disposable database only");
 const original = new ExcelJS.Workbook(), final = new ExcelJS.Workbook();
 await original.xlsx.readFile(process.env.SURVEY_TEST_FILE!); await final.xlsx.readFile(file!);
 const oldSheet=original.worksheets[0], newSheet=final.getWorksheet("3 Survey responses")!;
 const oldHeaders=oldSheet.getRow(1).values as ExcelJS.CellValue[], newHeaders=newSheet.getRow(3).values as ExcelJS.CellValue[];
 for(const q of DOMAINS.flatMap(d=>d.questions)) {
  const oldCol=oldHeaders.findIndex(h=>String(h??"").startsWith(q.code+".")),newCol=newHeaders.findIndex(h=>String(h??"").startsWith(q.code+"."));
  for(let i=0;i<10;i++) assert.equal(normalizeSurveyAnswer(String(newSheet.getRow(i+4).getCell(newCol).value??"")),normalizeSurveyAnswer(String(oldSheet.getRow(i+2).getCell(oldCol).value??"")),`Original response ${i+1}, ${q.code}`);
 }
 const db=new PrismaClient();
 const run=(dry=false)=>spawnSync(process.execPath,["--import","tsx","scripts/import-survey.ts",file!,...(dry?["--dry-run"]:[])],{encoding:"utf8",env:process.env});
 const snapshot=async()=>JSON.stringify({submissions:await db.submission.findMany({include:{answers:{orderBy:{id:"asc"}}},orderBy:{id:"asc"}}),scores:await db.scoreRecord.findMany({orderBy:{id:"asc"}}),nrens:await db.nren.findMany({orderBy:{id:"asc"}}),users:await db.user.findMany({orderBy:{id:"asc"}}),audit:await db.auditLog.count()});
 try {
  assert.equal(await db.nren.count(),27);
  assert.equal(await db.scoreRecord.count(),9);
  const originals=await db.submission.findMany({include:{answers:{orderBy:{id:"asc"}}},orderBy:{id:"asc"}});
  const oldScores=await db.scoreRecord.findMany({orderBy:{id:"asc"}});
  const consent=await db.nren.findMany({select:{id:true,consent:true,anonLabel:true},orderBy:{id:"asc"}});
  const beforeStats=regionalAverage(await publishedScores(2026));
  const before=await snapshot(); const dry=run(true);assert.equal(dry.status,0,dry.stdout+dry.stderr);assert.match(dry.stdout,/15 NRENs from 16 responses/);assert.equal(await snapshot(),before);
  const result=run();assert.equal(result.status,0,result.stdout+result.stderr);
  const importedReport=JSON.parse(readFileSync("data/private/survey-import-report-2026.json","utf8"));
  assert.equal(importedReport.records.filter((r:{action:string})=>r.action==="new baseline").length,6);
  assert.equal(await db.nren.count(),27);assert.equal(await db.scoreRecord.count(),15);assert.equal(await db.submission.count(),15);
  assert.equal(await db.submission.count({where:{status:{not:"APPROVED"}}}),0);
  assert.deepEqual(await db.nren.findMany({select:{id:true,consent:true,anonLabel:true},orderBy:{id:"asc"}}),consent);
  assert.deepEqual(await db.submission.findMany({where:{id:{in:originals.map(s=>s.id)}},include:{answers:{orderBy:{id:"asc"}}},orderBy:{id:"asc"}}),originals);
  assert.deepEqual(await db.scoreRecord.findMany({where:{id:{in:oldScores.map(s=>s.id)}},orderBy:{id:"asc"}}),oldScores);
  for(const score of await db.scoreRecord.findMany({include:{nren:{include:{submissions:{include:{answers:true}}}}}})) {
   const calculated=computeAll(score.nren.submissions[0].answers);
   assert.ok(Math.abs(calculated.overall!-score.overall)<1e-10);
   assert.deepEqual(JSON.parse(score.domainScores),calculated.domains);
   assert.equal(score.source,"BASELINE_2026");assert.equal(score.published,true);
  }
  const expected:Record<string,number>={aarnet:70,cernet:71.9047619047619,harnet:36.66666666666667,camren:32.38095238095239,myren:56.19047619047619,drukren:58.57142857142857};
  for(const [slug,index] of Object.entries(expected)){const score=await db.scoreRecord.findFirstOrThrow({where:{nren:{slug}}});assert.ok(Math.abs(score.overall-index)<1e-10,slug);}
  const scores=await publishedScores(2026);assert.equal(scores.length,15);
  const afterStats=regionalAverage(scores);
  assert.equal(afterStats!.overall,Math.round(scores.reduce((a,b)=>a+b.overall,0)/15*10)/10);
  for(const slug of ["aarnet","harnet"]){
   const comparison=await registryComparison(db,{id:"test",role:"ADMIN",nren:null},slug);
   assert.equal(comparison.status,"available");assert.equal(comparison.year,2026);
  }
  const aarnet=await db.submission.findFirstOrThrow({where:{nren:{slug:"aarnet"}},include:{answers:true}});
  assert.equal(aarnet.answers.find(a=>a.questionCode==="4.1")!.level,4);
  assert.ok(!aarnet.answers.some(a=>a.questionCode==="4.2"));
  const harnet=await db.submission.findFirstOrThrow({where:{nren:{slug:"harnet"}},include:{answers:true}});
  assert.equal(harnet.answers.find(a=>a.questionCode==="1.2")!.level,2);
  assert.equal(harnet.answers.find(a=>a.questionCode==="2.3")!.level,3);
  const stable=await snapshot();assert.equal(run().status,0);assert.equal(await snapshot(),stable);
  // Publication consent remains decisive even for a published historical baseline.
  await db.nren.update({where:{slug:"harnet"},data:{consent:"HIDDEN"}});
  assert.equal((await publishedScores(2026)).length,14);
  await db.nren.update({where:{slug:"harnet"},data:{consent:consent.find(n=>n.id===harnet.nrenId)!.consent}});
  const report=importedReport;
  writeFileSync("data/private/release4-validated-statistics.json",JSON.stringify({before:beforeStats,after:afterStats,countBefore:9,countAfter:15,records:report.records,interpretations:report.interpretations},null,2));
  console.log(JSON.stringify({before:beforeStats,after:afterStats,count:15}));
 }finally{await db.$disconnect();await shared.$disconnect();}
});
