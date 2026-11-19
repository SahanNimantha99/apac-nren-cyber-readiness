import assert from 'node:assert/strict';
import {PrismaClient} from '@prisma/client';
import {SignJWT} from 'jose';
const base=process.env.SITE_URL;
if(new URL(process.env.DATABASE_URL).pathname!=='/nren_workbook_test'||!base.startsWith('http://127.0.0.1:'))throw Error('Disposable local test database only');
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const db=new PrismaClient();const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--single-process','--no-zygote','--disable-gpu']});
const context=await browser.newContext();const page=await context.newPage();page.setDefaultTimeout(15000);page.setDefaultNavigationTimeout(15000);
try{
 const nren=await db.nren.findUniqueOrThrow({where:{id:'fixture-nren'}});
 await db.user.deleteMany({where:{email:'viewer@example.invalid'}});
 const viewer=await db.user.create({data:{email:'viewer@example.invalid',name:'Test Viewer',passwordHash:'not-a-password',status:'ACTIVE',role:'VIEWER',nrenId:nren.id}});
 const secret='NEVER_PUBLISH_THIS_PRIVATE_NAME';await db.nren.update({where:{slug:'fixture-2'},data:{name:secret,fullName:secret,country:secret}});
 const token=await new SignJWT({uid:viewer.id,stage:'full',sv:0}).setProtectedHeader({alg:'HS256'}).setIssuedAt().setExpirationTime('1h').sign(new TextEncoder().encode(process.env.SESSION_SECRET));
 await context.addCookies([{name:'nren_session',value:token,url:base,httpOnly:true,sameSite:'Lax'}]);
 await page.goto(base+'/portal');assert.ok(page.url().endsWith('/portal/viewer'));assert.ok(await page.getByRole('heading',{name:'NREN results & history'}).isVisible());
 assert.ok((await page.locator('body').innerText()).includes(secret));
 await page.goto(base+'/portal/admin/users');assert.ok(!page.url().includes('/admin/users'));
 for(const endpoint of ['/portal/evidence/anything','/portal/history/export','/portal/admin/reports/export']){const res=await context.request.get(base+endpoint);assert.equal(res.status(),403,endpoint);}
 const report=await context.request.get(base+'/portal/viewer/export');assert.equal(report.status(),200);assert.ok(!(await report.text()).includes('Evidence note'));
 await context.clearCookies();
 await page.goto(base+'/results');assert.ok(!(await page.locator('body').innerText()).includes(secret));
 await context.addCookies([{name:'nren_session',value:token,url:base,httpOnly:true,sameSite:'Lax'}]);
 for(const path of ['/portal/assessment','/portal/consent','/portal/team','/portal/history','/portal/recommendations']){await page.goto(base+path);assert.ok(!page.url().endsWith(path),path);}
 const adminToken=await new SignJWT({uid:'fixture-admin',stage:'full',sv:0}).setProtectedHeader({alg:'HS256'}).setIssuedAt().setExpirationTime('1h').sign(new TextEncoder().encode(process.env.SESSION_SECRET));
 await context.addCookies([{name:'nren_session',value:adminToken,url:base,httpOnly:true,sameSite:'Lax'}]);
 await page.goto(base+'/portal/admin/users');
 const changeForm=page.locator('form').filter({has:page.locator('input[name=userId][value="'+viewer.id+'"]')}).filter({has:page.locator('select[name=role]')});
 assert.equal(await changeForm.count(),1);
 await context.addCookies([{name:'nren_session',value:token,url:base,httpOnly:true,sameSite:'Lax'}]);
 await changeForm.locator('select[name=role]').selectOption('ADMIN');await changeForm.getByRole('button',{name:'Set',exact:true}).click();
 await page.waitForURL('**/portal/viewer');
 assert.equal((await db.user.findUniqueOrThrow({where:{id:viewer.id}})).role,'VIEWER','Viewer forged admin action must not escalate privileges');
 await db.user.update({where:{id:viewer.id},data:{status:'DISABLED',sessionVersion:{increment:1}}});
 await page.goto(base+'/portal/viewer');assert.ok(page.url().includes('/portal/login'));
 console.log('PASS Project Viewer: named access, protected routes, safe CSV, revocation; public identity privacy.');
}finally{await browser.close();await db.$disconnect();}
