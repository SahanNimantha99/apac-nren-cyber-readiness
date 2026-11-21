import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {mkdtemp,rm} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import {PrismaClient} from '@prisma/client';
import {createHash} from 'node:crypto';
import bcrypt from 'bcryptjs';
import {DOMAINS} from '../src/lib/framework-data';
if(new URL(process.env.DATABASE_URL??'postgresql://localhost/missing').pathname!=='/nren_workbook_test')throw Error('Disposable database only');
const db=new PrismaClient();
test('database action regressions: atomic save, complete approval, round reopening, Viewer protection and auth races',async()=>{
 const dir=await mkdtemp(join(process.cwd(),'.audit-test-'));
 const approver=await db.user.findUniqueOrThrow({where:{id:'fixture-approver'},include:{nren:true}}),admin=await db.user.findUniqueOrThrow({where:{id:'fixture-admin'},include:{nren:true}});
 const globals=globalThis as typeof globalThis & {auditDb?:typeof db;auditUser?:typeof approver;auditUid?:string;auditMail?:number};globals.auditDb=db;globals.auditUser=approver;globals.auditMail=0;
 try{
  const outfile=join(dir,'actions.mjs');
  await build({stdin:{contents:'export * from "./src/app/portal/actions/auth";export {saveAssessment} from "./src/app/portal/actions/assessment";export {reviewSubmission,roundAction} from "./src/app/portal/actions/admin";export {setMemberStatus} from "./src/app/portal/actions/nren";',resolveDir:process.cwd()},outfile,bundle:true,platform:'node',format:'esm',packages:'external',plugins:[{name:'test-boundaries',setup(b){
   const replacements:Record<string,string>={
    'server-only':'','next/cache':'export function revalidatePath(){}','next/navigation':'export function redirect(path){throw Error("REDIRECT:"+path)}',
    '@/lib/db':'export const db=globalThis.auditDb;','./db':'export const db=globalThis.auditDb;',
    '@/lib/session':'export async function requireUser(){return globalThis.auditUser} export async function requireNrenUser(){return globalThis.auditUser} export async function revokeSessions(){} export async function createSession(){} export async function destroySession(){} export async function readSession(){return {uid:globalThis.auditUid,sv:0,stage:"mfa"}}',
    '@/lib/mail':'export async function sendMail(){globalThis.auditMail++;return true} export async function sendMailToAll(){}',
   };b.onResolve({filter:/.*/},a=>a.path in replacements?{path:a.path,namespace:'fake'}:undefined);b.onLoad({filter:/.*/,namespace:'fake'},a=>({contents:replacements[a.path]}));
  }}]});
  const actions=await import(pathToFileURL(outfile).href);
  const round=await db.round.create({data:{year:2030,status:'OPEN'}});await db.round.updateMany({where:{status:'OPEN',id:{not:round.id}},data:{status:'CLOSED'}});
  for(const d of DOMAINS){const domain=await db.domain.findUniqueOrThrow({where:{key:d.key}});for(const [order,q] of d.questions.entries())await db.question.create({data:{code:q.code,year:2030,domainId:domain.id,text:q.text,options:JSON.stringify(q.options),order}});}
  const form=new FormData();form.set('intent','draft');for(const q of DOMAINS.flatMap(d=>d.questions))form.set('level_'+q.code,'3');assert.ok((await actions.saveAssessment(undefined,form)).ok);
  const sub=await db.submission.findUniqueOrThrow({where:{nrenId_roundId:{nrenId:approver.nrenId!,roundId:round.id}}});
  await db.$executeRawUnsafe(`CREATE FUNCTION audit_reject_answer() RETURNS trigger AS $$ BEGIN IF NEW."questionCode"='2.1' THEN RAISE EXCEPTION 'Synthetic answer failure'; END IF; RETURN NEW; END; $$ LANGUAGE plpgsql`);await db.$executeRawUnsafe('CREATE TRIGGER audit_reject_answer BEFORE UPDATE ON "Answer" FOR EACH ROW EXECUTE FUNCTION audit_reject_answer()');
  form.set('level_1.1','4');try{assert.ok((await actions.saveAssessment(undefined,form)).error);assert.equal((await db.answer.findUniqueOrThrow({where:{submissionId_questionCode:{submissionId:sub.id,questionCode:'1.1'}}})).level,3);}finally{await db.$executeRawUnsafe('DROP TRIGGER audit_reject_answer ON "Answer"');await db.$executeRawUnsafe('DROP FUNCTION audit_reject_answer()');}
  form.delete('level_1.1');assert.ok((await actions.saveAssessment(undefined,form)).ok);assert.equal(await db.answer.count({where:{submissionId:sub.id}}),18);await db.submission.update({where:{id:sub.id},data:{status:'SUBMITTED'}});assert.ok((await actions.saveAssessment(undefined,form)).error);
  const viewer=await db.user.create({data:{email:'audit-disabled-viewer@example.invalid',name:'Disabled viewer',passwordHash:'not-a-password',role:'VIEWER',status:'DISABLED',nrenId:approver.nrenId}}),member=new FormData();member.set('id',viewer.id);member.set('status','ACTIVE');await actions.setMemberStatus(member);assert.equal((await db.user.findUniqueOrThrow({where:{id:viewer.id}})).status,'DISABLED');
  globals.auditUser=admin;const review=new FormData();review.set('submissionId',sub.id);review.set('op','approve');await assert.rejects(()=>actions.reviewSubmission(review),/All 19/);assert.equal((await db.submission.findUniqueOrThrow({where:{id:sub.id}})).status,'SUBMITTED');assert.equal(await db.scoreRecord.count({where:{roundId:round.id}}),0);
  const older=await db.round.findUniqueOrThrow({where:{year:2027}}),reopen=new FormData();reopen.set('roundId',older.id);reopen.set('op','reopen');await actions.roundAction(reopen);assert.equal(await db.round.count({where:{status:'OPEN'}}),1);assert.equal((await db.round.findUniqueOrThrow({where:{id:older.id}})).status,'OPEN');
  const password='Synthetic-password-for-tests-42!';const user=await db.user.create({data:{email:'audit-races@example.invalid',name:'Auth test',role:'VIEWER',status:'ACTIVE',passwordHash:await bcrypt.hash(password,4)}});globals.auditUid=user.id;
  const bad=new FormData();bad.set('email',user.email);bad.set('password','incorrect');await Promise.all(Array.from({length:5},()=>actions.login(undefined,bad)));const locked=await db.user.findUniqueOrThrow({where:{id:user.id}});assert.equal(locked.failedLogins,5);assert.ok(locked.lockedUntil);
  await db.user.update({where:{id:user.id},data:{lockedUntil:new Date(Date.now()-1000)}});await actions.login(undefined,bad);assert.equal((await db.user.findUniqueOrThrow({where:{id:user.id}})).failedLogins,1);
  const setup=await Promise.all([actions.mfaSetupData(),actions.mfaSetupData()]);assert.equal(setup[0].secret,setup[1].secret);const encrypted=(await db.user.findUniqueOrThrow({where:{id:user.id}})).totpSecret;
  globals.auditMail=0;const request=new FormData();request.set('email',user.email);await Promise.all([actions.requestReset(undefined,request),actions.requestReset(undefined,request)]);await actions.requestReset(undefined,request);assert.equal(globals.auditMail,1);
  const token='synthetic-single-use-token';await db.user.update({where:{id:user.id},data:{resetTokenHash:createHash('sha256').update(token).digest('hex'),resetExpires:new Date(Date.now()+60000)}});const reset=new FormData();reset.set('token',token);reset.set('password',password);reset.set('confirm',password);
  const attempts=await Promise.allSettled([actions.resetPassword(undefined,reset),actions.resetPassword(undefined,reset)]);assert.equal(attempts.filter(x=>x.status==='rejected'&&String(x.reason).includes('REDIRECT:')).length,1);assert.equal(attempts.filter(x=>x.status==='fulfilled'&&x.value.error).length,1);const after=await db.user.findUniqueOrThrow({where:{id:user.id}});assert.equal(after.sessionVersion,1);assert.equal(after.totpSecret,encrypted);
 }finally{delete globals.auditDb;delete globals.auditUser;delete globals.auditUid;delete globals.auditMail;await rm(dir,{recursive:true,force:true});await db.$disconnect();}
});
