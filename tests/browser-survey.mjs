// Run after survey-import-db.test.ts against its disposable local database.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';
const base=process.env.SITE_URL;
if(new URL(process.env.DATABASE_URL).pathname!=='/nren_workbook_test' || !/^http:\/\/127\.0\.0\.1:\d+$/.test(base)) throw Error('Use the disposable database and local server only.');
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const db=new PrismaClient();
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox',...(process.env.CHROMIUM_SINGLE_PROCESS?['--single-process','--no-zygote','--in-process-gpu','--disable-gpu']:[])]});
const page=await browser.newPage({viewport:{width:1440,height:1000}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
try {
 await page.goto(base+'/results?year=2026');
 assert.equal(await page.locator('tbody tr').count(),28); // 27 NRENs + regional average
 assert.equal(await page.getByText('Survey not submitted',{exact:true}).count(),18);
 assert.ok((await page.locator('body').innerText()).includes('9 NRENs with published results'));
 assert.equal(await page.getByRole('link',{name:'REANNZ',exact:true}).count(),0,'Anonymous identity must stay private');
 const avg=await db.scoreRecord.aggregate({_avg:{overall:true},where:{published:true}});
 assert.ok((await page.locator('tbody tr').last().innerText()).includes(Math.round(avg._avg.overall).toString()));
 mkdirSync('test-results',{recursive:true});
 await page.screenshot({path:'test-results/survey-results-desktop.png',fullPage:true});
 await page.goto(base+'/results/aarnet?year=2026');
 assert.ok(await page.getByText('Survey not submitted',{exact:true}).isVisible());
 assert.equal(await page.locator('body').getByText('/100',{exact:true}).count(),0);
 await page.goto(base+'/results/learn?year=2026');
 assert.ok(await page.getByRole('heading',{name:'LEARN',exact:true}).isVisible());
 assert.ok((await page.locator('body').innerText()).includes('free-text answers coded against the workbook criteria'));
 await page.screenshot({path:'test-results/survey-scorecard-desktop.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});
 await page.goto(base+'/results?year=2026');
 await page.screenshot({path:'test-results/survey-results-mobile.png',fullPage:true});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'Page must not overflow on mobile');
 await page.goto(base+'/results?year=2026&country=Australia');
 assert.equal(await page.locator('tbody tr').count(),1);
 assert.ok(await page.getByText('Survey not submitted',{exact:true}).isVisible());
 // A submitted, unpublished response is not labelled as missing.
 const aarnet=await db.nren.findUniqueOrThrow({where:{slug:'aarnet'}});
 const round=await db.round.findUniqueOrThrow({where:{year:2026}});
 await db.submission.create({data:{nrenId:aarnet.id,roundId:round.id,status:'SUBMITTED',submittedAt:new Date()}});
 await page.goto(base+'/results/aarnet?year=2026');
 assert.ok(await page.getByText('Survey submitted; results not published',{exact:true}).isVisible());
 await db.nren.update({where:{id:aarnet.id},data:{consent:'HIDDEN'}});
 await page.goto(base+'/results?year=2026');
 assert.equal(await page.locator('tbody tr').count(),27);
 assert.equal(await page.getByRole('link',{name:'AARNet',exact:true}).count(),0);
 await page.goto(base+'/results/aarnet?year=2026');
 assert.ok((await page.locator('body').innerText()).includes('404'));
 await page.goto(base+'/results/learn?year=2025');
 assert.ok((await page.locator('body').innerText()).includes('404'),'Never silently substitute another year');
 await page.goto(base+'/results?year=2025');
 assert.ok((await page.locator('body').innerText()).includes('404'));
 assert.deepEqual(errors,[]);
 console.log('Browser survey checks passed: 27 NRENs, 18 missing surveys, scores, filters, consent, unpublished results, mobile, year handling.');
} finally {await browser.close();await db.$disconnect();}
