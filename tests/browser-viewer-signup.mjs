import assert from 'node:assert/strict';
import {PrismaClient} from '@prisma/client';
import {SignJWT} from 'jose';
const base=process.env.SITE_URL;
if(new URL(process.env.DATABASE_URL).pathname!=='/nren_workbook_test'||!base.startsWith('http://127.0.0.1:'))throw Error('Disposable localhost only');
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--single-process','--no-zygote','--disable-gpu']});
const db=new PrismaClient(),context=await browser.newContext(),page=await context.newPage();
const email='new-viewer@example.invalid', password='Synthetic-viewer-password-42!';
async function fill(){await page.locator('[name=name]').fill('NREN applicant');await page.locator('[name=email]').fill(email);await page.locator('[name=jobTitle]').fill('Security lead');await page.locator('[name=role][value=EDITOR]').check();await page.locator('[name=nrenId]').selectOption('NEW');await page.locator('[name=newNrenName]').fill('Synthetic NREN');await page.locator('[name=newNrenCountry]').fill('LK');await page.locator('[name=note]').fill('Requesting NREN assessment access.');await page.locator('[name=password]').fill(password);await page.locator('[name=confirm]').fill(password);await page.locator('[name=consent]').check();}
try{
 const count=await db.nren.count();
 // Only Editor and Approver may be requested publicly, even with browser tampering.
 for(const role of ['VIEWER','ADMIN']){
  await page.goto(base+'/portal/signup');
  assert.deepEqual(await page.locator('input[name=role]').evaluateAll(elements=>elements.map(e=>e.value)),['EDITOR','APPROVER']);
  await fill();
  await page.locator('[name=role][value=EDITOR]').evaluate((e,value)=>{e.value=value},role);
  await page.getByRole('button',{name:'Submit request'}).click();
  await page.getByText('Choose Editor or Approver.',{exact:true}).waitFor();
  assert.equal(await db.user.count({where:{email}}),0);
 }
 await page.goto(base+'/portal/signup');await fill();await page.getByRole('button',{name:'Submit request'}).click();await page.waitForURL('**/portal/signup/done');
 let user=await db.user.findUniqueOrThrow({where:{email}});assert.equal(user.role,'EDITOR');assert.equal(user.status,'PENDING');assert.equal(user.nrenId,null);assert.equal(user.requestedNren,'Synthetic NREN (LK)');assert.equal(await db.nren.count(),count);
 await page.goto(base+'/portal/login');await page.locator('[name=email]').fill(email);await page.locator('[name=password]').fill(password);await page.getByRole('button',{name:'Continue',exact:true}).click();await page.getByText(/Your account is awaiting approval/).waitFor();
 const token=await new SignJWT({uid:'fixture-admin',stage:'full',sv:0}).setProtectedHeader({alg:'HS256'}).setIssuedAt().setExpirationTime('1h').sign(new TextEncoder().encode(process.env.SESSION_SECRET));await context.addCookies([{name:'nren_session',value:token,url:base,httpOnly:true,sameSite:'Lax'}]);
 await page.goto(base+'/portal/admin/users');const form=page.locator('form').filter({has:page.locator(`input[name=userId][value="${user.id}"]`)}).filter({has:page.getByRole('button',{name:'Approve',exact:true})});assert.equal(await form.locator('[name=role]').inputValue(),'EDITOR');await form.locator('[name=role]').selectOption('VIEWER');await form.getByRole('button',{name:'Approve',exact:true}).click();await page.waitForTimeout(600);
 user=await db.user.findUniqueOrThrow({where:{email}});assert.equal(user.status,'ACTIVE');assert.equal(user.role,'VIEWER');assert.equal(user.nrenId,null);assert.equal(await db.nren.count(),count);
 await context.clearCookies();await page.goto(base+'/portal/login');await page.locator('[name=email]').fill(email);await page.locator('[name=password]').fill(password);await page.getByRole('button',{name:'Continue',exact:true}).click();await page.waitForURL('**/portal/mfa');assert.equal((await context.request.get(base+'/portal/viewer',{maxRedirects:0})).status(),307);
 console.log('PASS public Viewer and ADMIN rejected, Editor request pending, admin assigns Viewer without NREN creation/link, existing MFA boundary');
}finally{await db.$disconnect();await browser.close();}
