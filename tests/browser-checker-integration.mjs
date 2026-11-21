import assert from 'node:assert/strict';
import {PrismaClient} from '@prisma/client';
import {SignJWT} from 'jose';
import {mkdirSync} from 'node:fs';
import framework from '../src/lib/framework-data.ts';
const {DOMAINS}=framework,base=process.env.SITE_URL;
if(new URL(process.env.DATABASE_URL).pathname!=='/nren_workbook_test'||!base.startsWith('http://127.0.0.1:'))throw Error('Disposable localhost only');
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--single-process','--no-zygote','--disable-gpu']});
const db=new PrismaClient(),context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage();
const errors=[];page.on('pageerror',e=>errors.push(e.message));let nren;
async function theme(expected){await page.waitForFunction(t=>document.documentElement.dataset.theme===t,expected);}
async function run(){await page.goto(base+'/registry-checker/');const csrf=await page.locator('meta[name="csrf-token"]').getAttribute('content');const r=await context.request.post(base+'/registry-checker/api/runs',{data:{name:'LEARN',asn:'AS38229',domain:'learn.ac.lk',country:'LK',aliases:[]},headers:{'X-CSRF-Token':csrf}});assert.equal(r.status(),202);const{id}=await r.json();for(let i=0;i<100;i++){const result=await(await context.request.get(base+'/registry-checker/api/runs/'+id)).json();if(result.state==='complete')return{id,result};assert.notEqual(result.state,'error');await page.waitForTimeout(100)}throw Error('Checker timeout');}
try{
 await page.goto(base+'/about');
 for(const pref of ['dark','light']){
  await page.evaluate(p=>{localStorage.setItem('theme',p);window.dispatchEvent(new Event('pageshow'))},pref);await theme(pref);await page.goto(base+'/registry-checker/');await theme(pref);await page.reload();await theme(pref);await page.locator('#theme-toggle').click();if(pref==='dark')await page.locator('#theme-toggle').click();const target=pref==='dark'?'light':'dark';await theme(target);await page.goBack();await theme(target);assert.match(await page.getByRole('button',{name:/theme.*Switch to/}).first().getAttribute('aria-label'),new RegExp(target+' theme','i'));await page.goForward();await theme(target);
 }
 await page.evaluate(()=>{localStorage.setItem('theme','system');window.dispatchEvent(new Event('pageshow'))});await page.emulateMedia({colorScheme:'dark'});await theme('dark');await page.emulateMedia({colorScheme:'light'});await theme('light');
 const other=await context.newPage();await other.goto(base+'/about');await other.evaluate(()=>localStorage.setItem('theme','dark'));await theme('dark');await other.close();
 mkdirSync('test-results',{recursive:true});await page.screenshot({path:'test-results/checker-desktop.png',fullPage:true});
 assert.equal(await page.locator('.nh-row').evaluate(e=>e.getBoundingClientRect().height),64);
 const links=await page.locator('.nh-desktop a').evaluateAll(a=>a.map(e=>({text:e.textContent,href:e.getAttribute('href')})));
 await page.goto(base+'/about');assert.deepEqual(links,await page.locator('nav[aria-label="Main"]').first().locator('a').evaluateAll(a=>a.map(e=>({text:e.textContent,href:e.getAttribute('href')}))));await page.screenshot({path:'test-results/main-desktop.png',fullPage:true});
 for(const route of ['/','/about','/framework','/results','/results/trends','/results/fixture-nren','/self-assessment','/tools','/news','/contact','/guide','/portal/login','/portal/signup'])assert.equal((await page.goto(base+route)).status(),200,route);
 for(const width of [390,768,1024,1440]){await page.setViewportSize({width,height:844});for(const route of ['/about','/registry-checker/']){await page.goto(base+route);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`${route} ${width}`);}if(width<1280){await page.locator('#menu-toggle').click();assert.ok(await page.locator('.nh-mobile nav a[href="/tools"]').isVisible());assert.ok(await page.locator('.nh-login').isVisible());assert.equal(await page.locator('.nren-header a[href="/portal"]').count(),0);}}
 await page.setViewportSize({width:390,height:844});await page.goto(base+'/registry-checker/');await page.screenshot({path:'test-results/checker-mobile.png',fullPage:true});
 console.log('PASS public routes, header parity, responsive 390/768/1024/1440, themes, Back/Forward, refresh, system and cross-tab');
 const token=await new SignJWT({uid:'fixture-admin',stage:'full',sv:0}).setProtectedHeader({alg:'HS256'}).setIssuedAt().setExpirationTime('1h').sign(new TextEncoder().encode(process.env.SESSION_SECRET));await context.addCookies([{name:'nren_session',value:token,url:base,httpOnly:true,sameSite:'Lax'}]);
 nren=await db.nren.create({data:{slug:'learn',name:'LEARN',fullName:'Synthetic checker fixture',country:'Test',anonLabel:'Fixture only'}});
 const subs=[];for(const year of [2026,2027]){const round=await db.round.findUniqueOrThrow({where:{year}});subs.push(await db.submission.create({data:{nrenId:nren.id,roundId:round.id,status:'APPROVED',answers:{create:DOMAINS.flatMap(d=>d.questions.map(q=>({questionCode:q.code,level:3})))}}}));}
 const first=await run();assert.equal(first.result.survey_year,2027);assert.equal(first.result.rows.length,8);assert.ok(first.result.rows[0].survey_answer);
 for(const kind of ['report','summary','csv','json','zip']){const r=await context.request.get(base+`/registry-checker/api/runs/${first.id}/download/${kind}`);assert.equal(r.status(),200);if(kind!=='zip')assert.match(await r.text(),/2027/);}
 for(const status of ['SUBMITTED','RETURNED']){await db.submission.update({where:{id:subs[1].id},data:{status}});assert.equal((await run()).result.survey_year,2026);}
 await context.clearCookies();const publicRun=await run();assert.equal(publicRun.result.survey_year,null);assert.ok(publicRun.result.rows.every(r=>!r.survey_answer));assert.equal((await context.request.get(base+`/registry-checker/api/runs/${first.id}/download/json`)).status(),404);assert.deepEqual(errors,[]);
 console.log('PASS real proxy → Python integration, latest approved, pending/returned fallback, eight findings, five downloads, public confidentiality, logout denial (upstreams simulated)');
}finally{if(nren){await db.submission.deleteMany({where:{nrenId:nren.id}});await db.nren.delete({where:{id:nren.id}});}await db.$disconnect();await browser.close();}
