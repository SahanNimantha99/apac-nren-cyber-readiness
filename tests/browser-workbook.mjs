// Run against a local production server backed ONLY by nren_workbook_test.
// Install Playwright separately or set PLAYWRIGHT_MODULE to its module path.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';
import { SignJWT } from 'jose';
import framework from '../src/lib/framework-data.ts';
const { DOMAINS } = framework;
import scoring from '../src/lib/scoring-core.ts';
const { computeAll } = scoring;
const base=process.env.SITE_URL;
if(new URL(process.env.DATABASE_URL).pathname!=='/nren_workbook_test' || !/^http:\/\/127\.0\.0\.1:\d+$/.test(base)) throw new Error('Use the disposable database and a local test server only.');
const { chromium }=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const db=new PrismaClient();
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox', ...(process.env.CHROMIUM_SINGLE_PROCESS ? ['--single-process', '--no-zygote', '--in-process-gpu', '--disable-gpu'] : [])]});
const context=await browser.newContext({viewport:{width:1440,height:1000}});
const page=await context.newPage();
const errors=[];page.on('pageerror',e=>errors.push(e.message));
page.on('dialog', d=>d.accept());
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
async function login(role){
 const token=await new SignJWT({uid:`fixture-${role}`,stage:'full',sv:0}).setProtectedHeader({alg:'HS256'}).setIssuedAt().setExpirationTime('1h').sign(new TextEncoder().encode(process.env.SESSION_SECRET));
 await context.addCookies([{name:'nren_session',value:token,url:base,httpOnly:true,sameSite:'Lax'}]);
}
async function waitFor(check,label){for(let i=0;i<100;i++){if(await check())return;await page.waitForTimeout(100);}throw new Error('Timeout: '+label);}
try {
 await page.goto(base+'/self-assessment');
 await page.getByRole('button',{name:'Results',exact:true}).click();
 assert.ok(await page.getByText('No answers yet',{exact:true}).isVisible());
 await page.getByRole('button',{name:'Start the assessment'}).click();
 let posts=0;page.on('request',r=>{if(r.method()==='POST')posts++;});
 for(let i=0;i<DOMAINS.length;i++){
  const fields=page.locator('fieldset');assert.equal(await fields.count(),DOMAINS[i].questions.length);
  for(let j=0;j<DOMAINS[i].questions.length;j++){
   const f=fields.nth(j), q=DOMAINS[i].questions[j];
   assert.ok((await f.innerText()).includes(q.text));
   assert.deepEqual(await f.locator('label').allTextContents(),q.options.map(o=>o.label));
   assert.equal(await f.locator('input[type=radio]').count(),5);
   await f.locator('label').nth(2).click();
  }
  if(i===0) assert.ok(await page.getByText('Answer at least one question in every domain to see your overall score',{exact:true}).isVisible());
  await page.getByRole('button',{name:i===6?'See my results':/^Next:/}).click();
 }
 assert.ok(await page.getByRole('img',{name:'Readiness Index 60 out of 100',exact:true}).isVisible());
 assert.ok(await page.getByRole('heading',{name:'Level 3: Defined',exact:true}).isVisible());
 assert.equal(posts,0,'Public answers must never be posted');
 mkdirSync('test-results',{recursive:true});
 await page.screenshot({path:'test-results/self-assessment-desktop.png',fullPage:true});
 await page.getByRole('button',{name:/Switch to light theme/}).first().click();
 await page.getByRole('button',{name:/Switch to dark theme/}).first().click();
 assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
 await page.screenshot({path:'test-results/self-assessment-dark.png',fullPage:true});
 await page.getByRole('button',{name:/Switch to system theme/}).first().click();
 await page.emulateMedia({media:'print'});
 await page.pdf({path:'test-results/self-assessment-print.pdf',format:'A4',printBackground:true});
 await page.emulateMedia({media:'screen'});
 await page.getByRole('button',{name:'Start again',exact:true}).click();
await page.setViewportSize({ width: 390, height: 844 });

await page.evaluate(async () => {
  await document.fonts.ready;
  await new Promise(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(resolve))
  );
});

const mobile = await page.evaluate(() => ({
  viewport: window.innerWidth,
  htmlWidth: document.documentElement.scrollWidth,
  bodyWidth: document.body.scrollWidth,
  overflowingElements: [...document.querySelectorAll("body *")]
    .filter(el => el.getBoundingClientRect().right > innerWidth + 2)
    .slice(0, 15)
    .map(el => ({
      tag: el.tagName,
      className: String(el.className).slice(0, 100),
      right: Math.round(el.getBoundingClientRect().right)
    }))
}));

console.log("MOBILE LAYOUT:", JSON.stringify(mobile, null, 2));

const overflowPixels = mobile.htmlWidth - mobile.viewport;

assert.ok(
  overflowPixels <= 2,
  `Mobile layout overflowed horizontally by ${overflowPixels}px`
);

 await page.screenshot({path:'test-results/self-assessment-mobile.png',fullPage:true});
 // Seven answers, one in each domain: provisional overall is valid.
 for(let i=0;i<7;i++){await page.locator('fieldset').first().locator('label').nth(2).click();await page.getByRole('button',{name:i===6?'See my results':/^Next:/}).click();}
 assert.ok(await page.getByRole('img',{name:'Readiness Index 60 out of 100',exact:true}).isVisible());
 assert.ok(await page.getByText('Provisional: based on 7 of 19 questions',{exact:true}).isVisible());
 await page.getByRole('button',{name:'Review answers',exact:true}).click();await page.getByRole('button',{name:'Clear answer',exact:true}).click();await page.getByRole('button',{name:'Results',exact:true}).click();
 assert.ok(await page.getByRole('heading',{name:'Overall score: n/a',exact:true}).isVisible());
 console.log('PASS public browser: 19 questions / 95 options, full and partial scores, clear/restart, privacy, mobile and print');
 await page.setViewportSize({width:1440,height:1000});
 await login('editor');await page.goto(base+'/portal/assessment');
 assert.equal(await page.locator('input[type=radio]:checked').count(),19);
 assert.equal(await page.getByRole('button',{name:'Approve & submit to project team'}).count(),0);
 assert.ok(await page.getByRole('button',{name:'Save & send to approver'}).isVisible());
 await page.goto(base+'/portal/admin/review');assert.ok(!page.url().includes('/admin/'));
 await login('approver');await page.goto(base+'/portal/assessment');
 await page.locator('input[name="level_1.1"][value="4"]').check();
 await page.getByRole('button',{name:'Approve & submit to project team',exact:true}).click();
 await page.getByText('Add evidence for each improvement before submitting: 1.1.', {exact:true}).waitFor();
 assert.equal(await db.submission.count({where:{round:{year:2027}}}),0);
 await page.locator('textarea[name="note_1.1"]').fill('Synthetic evidence: management approved the policy update.');
 await page.getByRole('button',{name:'Approve & submit to project team',exact:true}).click();
 await waitFor(async()=>await db.submission.count({where:{round:{year:2027},status:'SUBMITTED'}})===1,'submit');
 const current=await db.submission.findFirstOrThrow({where:{round:{year:2027}}});
 assert.equal(await db.scoreRecord.count({where:{round:{year:2027}}}),0);
 const old=await db.scoreRecord.findFirstOrThrow({where:{round:{year:2026}}});
 await login('admin');
 const round2026=await db.round.findUniqueOrThrow({where:{year:2026}});
 const fixture2=await db.nren.findUniqueOrThrow({where:{slug:'fixture-2'}});
 const baselinePending=await db.submission.create({data:{nrenId:fixture2.id,roundId:round2026.id,status:'SUBMITTED',submittedAt:new Date(),answers:{create:DOMAINS.flatMap(d=>d.questions.map(q=>({questionCode:q.code,level:2})))}}});
 await page.goto(base+'/portal/admin/review');
 assert.ok(await page.locator(`a[href="/portal/admin/review/${baselinePending.id}"]`).isVisible(),'Baseline submission must appear in the queue');
 assert.ok(await page.locator(`a[href="/portal/admin/review/${current.id}"]`).isVisible(),'Annual submission must appear in the queue');
 assert.equal(await db.submission.count({where:{status:'SUBMITTED'}}),2);
 await page.locator(`a[href="/portal/admin/review/${current.id}"]`).click();
 console.log('PASS review queue: pending baseline and annual submissions both visible and reachable');
 await page.getByText('Synthetic evidence: management approved the policy update.',{exact:true}).waitFor();
 await page.locator('textarea[name=note]').fill('Synthetic review: please clarify the evidence.');
 await page.getByRole('button',{name:'Return with comments',exact:true}).click();
 await waitFor(async()=>(await db.submission.findUniqueOrThrow({where:{id:current.id}})).status==='RETURNED','return');
 assert.equal(await db.scoreRecord.count({where:{round:{year:2027}}}),0);
 await login('approver');await page.goto(base+'/portal/assessment');
 assert.ok((await page.locator('body').innerText()).includes('please clarify'));
 await page.locator('textarea[name="note_1.1"]').fill('Synthetic evidence clarified: approved policy and review records.');
 await page.getByRole('button',{name:'Approve & submit to project team',exact:true}).click();
 await waitFor(async()=>(await db.submission.findUniqueOrThrow({where:{id:current.id}})).status==='SUBMITTED','resubmit');
 await login('admin');await page.goto(base+'/portal/admin/review/'+current.id);
 await page.locator('select[name="adjust_1.1"]').selectOption('5');
 await page.getByRole('button',{name:'Approve & recalculate score',exact:true}).click();
 await waitFor(async()=>(await db.submission.findUniqueOrThrow({where:{id:current.id}})).status==='APPROVED','approve');
 const score=await db.scoreRecord.findFirstOrThrow({where:{round:{year:2027}}});
 const answers=await db.answer.findMany({where:{submissionId:current.id}});
 close(score.overall,computeAll(answers).overall);assert.equal(score.published,false);
 close((await db.scoreRecord.findUniqueOrThrow({where:{id:old.id}})).overall,old.overall);
 assert.equal(await db.auditLog.count({where:{action:'assessment.approved'}}),1);
 assert.equal(await db.auditLog.count({where:{action:'answer.adjusted'}}),1);
 await login('approver');await page.goto(base+'/portal/history');
 assert.ok((await page.locator('body').innerText()).includes(score.overall.toFixed(1)));
 const csv=await context.request.get(base+'/portal/history/export');assert.equal(csv.status(),200);assert.ok((await csv.text()).includes('2027'));
 await page.goto(base+'/portal/assessment');assert.equal(await page.getByRole('button',{name:'Approve & submit to project team',exact:true}).count(),0);
 console.log('PASS annual browser: prefill, roles, evidence requirement, submit, return/resubmit, reviewer correction, atomic approval, new score, old-year preservation, CSV, locked approval');
 // Force a database failure AFTER score calculation to prove approval is atomic.
 await login('admin');
 const failureNren=await db.nren.findUniqueOrThrow({where:{slug:'fixture-4'}});
 const failureSub=await db.submission.create({data:{nrenId:failureNren.id,roundId:current.roundId,status:'SUBMITTED',answers:{create:DOMAINS.flatMap(d=>d.questions.map(q=>({questionCode:q.code,level:3})))}}});
 await db.$executeRawUnsafe(`CREATE FUNCTION test_reject_approval_audit() RETURNS trigger AS $$ BEGIN IF NEW.action = 'assessment.approved' AND NEW.target LIKE 'FTEST4 %' THEN RAISE EXCEPTION 'Synthetic audit write failure'; END IF; RETURN NEW; END; $$ LANGUAGE plpgsql`);
 await db.$executeRawUnsafe(`CREATE TRIGGER test_reject_approval BEFORE INSERT ON "AuditLog" FOR EACH ROW EXECUTE FUNCTION test_reject_approval_audit()`);
 const errorCount=errors.length;
 try {
  await page.goto(base+'/portal/admin/review/'+failureSub.id);
  await page.locator('select[name="adjust_1.1"]').selectOption('4');
  const failedResponse=page.waitForResponse(r=>r.request().method()==='POST');
  await page.getByRole('button',{name:'Approve & recalculate score',exact:true}).click();
  assert.equal((await failedResponse).status(),500);
  assert.equal((await db.submission.findUniqueOrThrow({where:{id:failureSub.id}})).status,'SUBMITTED');
  assert.equal(await db.scoreRecord.count({where:{nrenId:failureNren.id}}),0);
  assert.equal((await db.answer.findFirstOrThrow({where:{submissionId:failureSub.id,questionCode:'1.1'}})).level,3);
  await page.waitForTimeout(300);
 } finally {
  await db.$executeRawUnsafe('DROP TRIGGER test_reject_approval ON "AuditLog"');
  await db.$executeRawUnsafe('DROP FUNCTION test_reject_approval_audit()');
 }
 errors.splice(errorCount); // Only the deliberately induced server failure is expected.
 console.log('PASS approval failure rollback: no leaked score, status change or answer adjustment');
 // Only approved published records are visible; privacy remains enforced.
 await context.clearCookies();const unauthorized=await context.request.get(base+'/portal/history/export');assert.equal(unauthorized.status(),401);
 await page.goto(base+'/results');assert.ok(!(await page.locator('body').innerText()).includes('2027'));
 await page.goto(base+'/framework');assert.ok((await page.locator('body').innerText()).includes('Level 1 gives 20/100'));
 assert.equal((await context.request.get(base+'/data/private/workbook-upgrade-report.json')).status(),404);
 assert.deepEqual(errors,[]);
 console.log('PASS access controls, unpublished year, framework formula, private path, no browser exceptions');
} finally {await browser.close();await db.$disconnect();}
