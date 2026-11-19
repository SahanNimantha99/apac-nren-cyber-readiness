import assert from 'node:assert/strict';
import {PrismaClient} from '@prisma/client';
import {SignJWT} from 'jose';
const base=process.env.SITE_URL;
if(new URL(process.env.DATABASE_URL).pathname!=='/nren_workbook_test'||!base.startsWith('http://127.0.0.1:'))throw Error('Disposable local database only');
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const db=new PrismaClient(), browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--single-process','--no-zygote','--disable-gpu']});
const context=await browser.newContext(),page=await context.newPage();
const errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await db.round.update({where:{year:2026},data:{notes:'2026 baseline. Preliminary until the Phase 4 analysis is final.'}});
 await page.goto(base+'/results?year=2026');
 assert.equal(await page.locator('tbody tr').count(),28);
 assert.equal(await page.getByText('Survey not submitted',{exact:true}).count(),12);
 assert.match(await page.locator('body').innerText(),/15 NRENs with published results/);
 assert.ok(!(await page.locator('body').innerText()).includes('Preliminary until'));
 assert.equal(await page.getByRole('link',{name:'HARNET',exact:true}).count(),0);
 for(const slug of ['aarnet','cernet','harnet','camren','myren','drukren']){
  const n=await db.nren.findUniqueOrThrow({where:{slug}});
  const publicSlug=n.consent==='NAMED'?slug:n.anonLabel.toLowerCase().replace(/\s+/g,'-');
  const score=await db.scoreRecord.findFirstOrThrow({where:{nrenId:n.id}});
  const row=page.locator('tbody tr').filter({has:page.locator(`a[href="/results/${publicSlug}?year=2026"]`)});
  assert.equal(await row.count(),1);assert.ok((await row.innerText()).includes(score.overall.toFixed(0)));
  const res=await context.request.get(base+`/results/${publicSlug}?year=2026`);assert.equal(res.status(),200);assert.ok(!(await res.text()).includes('Survey not submitted'));
 }
 await page.setViewportSize({width:390,height:844});await page.goto(base+'/results?year=2026');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
 for(const path of ['/','/results/trends']){const res=await context.request.get(base+path);assert.equal(res.status(),200);assert.ok(!(await res.text()).includes('ISIF Asia Fellowship'));}
 const admin=await db.user.create({data:{email:'release4-admin@example.invalid',name:'Test Admin',passwordHash:'not-a-password',role:'ADMIN',status:'ACTIVE'}});
 const token=await new SignJWT({uid:admin.id,stage:'full',sv:0}).setProtectedHeader({alg:'HS256'}).setIssuedAt().setExpirationTime('1h').sign(new TextEncoder().encode(process.env.SESSION_SECRET));
 await context.addCookies([{name:'nren_session',value:token,url:base,httpOnly:true,sameSite:'Lax'}]);
 await page.goto(base+'/portal/admin/review');assert.equal(await db.submission.count({where:{status:'SUBMITTED'}}),0);
 const csv=await context.request.get(base+'/portal/admin/reports/export?year=2026');assert.equal(csv.status(),200);const csvText=await csv.text();for(const name of ['AARNet','CERNET','HARNET','CamREN','MYREN','DrukREN'])assert.ok(csvText.includes(name),name);
 for(const [url,expected,status] of [['/files/tool.pdf','https://nrenreadiness.org/files/tool.pdf',302],['http://0.0.0.0:3000/files/tool.pdf','https://nrenreadiness.org/files/tool.pdf',302],['https://example.org/tool.pdf','https://example.org/tool.pdf',302],['javascript:alert(1)',null,503]]){
  const tool=await db.tool.upsert({where:{slug:'release4-test'},create:{slug:'release4-test',title:'Test',purpose:'Test',format:'PDF',version:'1',releasedAt:new Date(),licence:'test',url},update:{url,downloads:0}});
  const response=await context.request.get(base+'/tools/release4-test/download',{maxRedirects:0});assert.equal(response.status(),status);assert.equal(response.headers().location??null,expected);
  assert.equal((await db.tool.findUniqueOrThrow({where:{id:tool.id}})).downloads,status===302?1:0);
 }
 // Future interactive assessments retain approval validation; errors stay in the form.
 const round=await db.round.create({data:{year:2027,status:'OPEN'}});
 const questions=await db.question.findMany({where:{year:2026}});
 await db.question.createMany({data:questions.map(({id,...q})=>({...q,year:2027})),skipDuplicates:true});
 const n=await db.nren.findUniqueOrThrow({where:{slug:'aarnet'}});
 const sub=await db.submission.create({data:{nrenId:n.id,roundId:round.id,status:'SUBMITTED',submittedAt:new Date()}});
 await page.goto(base+'/portal/admin/review/'+sub.id);
 await page.getByRole('button',{name:'Approve & recalculate score'}).click();
 await page.getByRole('alert').getByText('All 19 workbook questions need valid answers before approval.',{exact:true}).waitFor();
 assert.equal((await db.submission.findUniqueOrThrow({where:{id:sub.id}})).status,'SUBMITTED');
 await page.getByRole('button',{name:'Return with comments'}).click();
 await page.getByRole('alert').getByText('Add a comment explaining what needs to change.',{exact:true}).waitFor();
 assert.deepEqual(errors,[]);
 console.log('PASS Release 4 browser: 15 heat-map scores, 12 nonrespondents, six scorecards, consent, mobile, reports/CSV, redirects/counters and inline review validation.');
}finally{await browser.close();await db.$disconnect();}
