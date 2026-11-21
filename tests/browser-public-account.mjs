// Requires a disposable fixture database populated by tests/workbook-db.test.ts.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { authenticator } from "otplib";
import { PrismaClient } from "@prisma/client";

const base = process.env.SITE_URL;
assert.equal(new URL(base).hostname, "127.0.0.1");
assert.equal(new URL(process.env.DATABASE_URL).pathname, "/nren_workbook_test");
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch();
const db = new PrismaClient();
const accounts = [];
const routes = ["/about", "/registry-checker/"];
const password = randomUUID();

async function checkGuest(page) {
  const header = page.locator("header.nren-header");
  assert.ok(await header.getByRole("link", {name:"Sign In", exact:true}).isVisible());
  assert.equal(await header.locator("a[href^='/portal']:not([href='/portal/login']), .nh-account").count(), 0);
}

try {
  for (const [index, [role, label, destination]] of [
    ["ADMIN", "Admin Portal", "/portal/admin"], ["EDITOR", "NREN Editor Portal", "/portal"],
    ["APPROVER", "NREN Approver Portal", "/portal"], ["VIEWER", "Project Viewer Portal", "/portal/viewer"],
  ].entries()) {
    const context = await browser.newContext();
    const page = await context.newPage();
    const name = "Alexandra Long Display Name " + role;
    const email = randomUUID() + "@example.invalid";
    accounts.push(email);
    await db.user.create({data:{name, email, role, status:"ACTIVE", passwordHash:await bcrypt.hash(password, 5),
      nrenId:["EDITOR","APPROVER"].includes(role) ? "fixture-nren" : null}});
    await page.goto(base + "/portal/login");
    await page.locator("[name=email]").fill(email);
    await page.locator("[name=password]").fill(password);
    await page.getByRole("button", {name:"Continue"}).click();
    await page.waitForURL("**/portal/mfa");
    const secret = await page.locator("details code").textContent();
    const other = await context.newPage();
    for (const path of routes) { await other.goto(base + path); await checkGuest(other); }
    await page.locator("[name=code]").fill(authenticator.generate(secret));
    await page.getByRole("button", {name:"Verify and sign in"}).click();
    await page.waitForURL(base + destination);
    await other.locator(".nh-account summary").waitFor();
    for (const path of routes) {
      await other.goto(base + path);
      const header = other.locator(".nren-header");
      assert.equal(await header.locator('a[href="/portal/login"]').count(), 0);
      await header.locator(".nh-account summary").click();
      assert.equal(await header.locator(".nh-fullname").textContent(), name);
      const link = header.getByRole("link", {name:label,exact:true});
      assert.equal(await link.getAttribute("href"), destination);
      await link.click(); await other.waitForURL(base + destination);
    }

    // The same font, row, logo and controls must occupy exactly the same boxes.
    for (const width of [320,390,768,1024,1440]) {
      await other.setViewportSize({width,height:900});
      let expected;
      for (const path of routes) {
        await other.goto(base + path);
        const boxes = await other.evaluate(async () => {
          await document.fonts.ready;
          return [".nh-row",".nh-logo",".nh-logo svg",".nh-logo small","#theme-toggle",".nh-account summary"].map(selector => {
            const r = document.querySelector(selector).getBoundingClientRect();
            return [r.x,r.y,r.width,r.height];
          });
        });
        if (expected) assert.deepEqual(boxes,expected,`${role} @ ${width}`);
        expected = boxes;
        assert.ok(boxes.at(-1)[0] + boxes.at(-1)[2] <= width);
      }
    }
    await page.goto(base + routes[(index + 1) % routes.length]);
    await other.goto(base + routes[index % routes.length]);
    assert.equal((await context.request.post(base + "/account/sign-out", {headers:{Origin:"https://other.invalid"}})).status(),403);
    await other.locator(".nh-account summary").click();
    await other.getByRole("button",{name:"Sign Out",exact:true}).click();
    await other.waitForURL("**/portal/login");
    await page.locator(".nh-login").waitFor();
    for (const path of routes) { await other.goto(base + path); await checkGuest(other); }
    await other.goto(base + destination); await other.waitForURL("**/portal/login");
    await context.close();
    console.log("Passed password, MFA, header parity and sign-out:", role);
  }
} finally {
  await browser.close();
  await db.user.deleteMany({where:{email:{in:accounts}}});
  await db.$disconnect();
}
