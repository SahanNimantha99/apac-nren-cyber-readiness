// Disposable local test DB only; exercises real password login and 2FA, not injected sessions.
import assert from 'node:assert/strict';
import {PrismaClient} from '@prisma/client';
import bcrypt from 'bcryptjs';
import {authenticator} from 'otplib';
import {createHash,createDecipheriv} from 'node:crypto';
const base=process.env.SITE_URL;
if(new URL(process.env.DATABASE_URL).pathname!=='/nren_workbook_test'||!base.startsWith('http://127.0.0.1:'))throw Error('Disposable database only');
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--single-process','--no-zygote','--disable-gpu']});
const db=new PrismaClient(),context=await browser.newContext(),page=await context.newPage();page.setDefaultTimeout(15000);page.setDefaultNavigationTimeout(15000);
try{
 const email='actual-auth@example.invalid',password='Synthetic-test-password-42!';
 await db.user.deleteMany({where:{email}});
 const user=await db.user.create({data:{email,name:'Authentication test',passwordHash:await bcrypt.hash(password,12),role:'VIEWER',status:'ACTIVE'}});
 await page.goto(base+'/portal/login');
 await page.locator('input[name=email]').fill(email);await page.locator('input[name=password]').fill('wrong-password');await page.getByRole('button',{name:'Continue',exact:true}).click();
 await page.getByText('Incorrect email or password.').waitFor({timeout:10000}).catch(async()=>{assert.ok((await page.locator('body').innerText()).match(/incorrect|invalid|not match/i));});
 assert.equal((await db.user.findUnique({where:{id:user.id}})).failedLogins,1);
 await page.locator('input[name=email]').fill(email);await page.locator('input[name=password]').fill(password);await page.getByRole('button',{name:'Continue',exact:true}).click();await page.waitForURL('**/portal/mfa');
 const saved=await db.user.findUniqueOrThrow({where:{id:user.id}});assert.ok(saved.totpSecret.startsWith('v1.'));
 const [,iv,tag,data]=saved.totpSecret.split('.');const dec=createDecipheriv('aes-256-gcm',createHash('sha256').update(process.env.ENCRYPTION_KEY).digest(),Buffer.from(iv,'base64url'));dec.setAuthTag(Buffer.from(tag,'base64url'));const secret=Buffer.concat([dec.update(Buffer.from(data,'base64url')),dec.final()]).toString();
 // Password-stage session must not grant portal access yet.
 const limited=await context.request.get(base+'/portal/viewer',{maxRedirects:0});assert.ok([307,303].includes(limited.status()));
 await page.locator('input[name=code]').fill(authenticator.generate(secret));await page.getByRole('button',{name:'Verify and sign in'}).click();await page.waitForURL('**/portal/viewer');
 assert.equal((await db.user.findUnique({where:{id:user.id}})).totpEnabled,true);
 await page.getByRole('button',{name:'Sign out'}).click();await page.waitForURL('**/portal/login');
 await page.goto(base+'/portal/viewer');assert.ok(page.url().endsWith('/portal/login'));
 console.log('PASS real password rejection, bcrypt login, encrypted TOTP enrolment, MFA stage isolation, sign-in and logout');
}finally{await browser.close();await db.$disconnect();}
