// Exercises the actual filtered news queue and confirmation dialog on a disposable app.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { SignJWT } from "jose";

const dbURL = new URL(process.env.DATABASE_URL);
const site = new URL(process.env.SITE_URL);
assert.equal(dbURL.hostname, "127.0.0.1");
assert.equal(dbURL.pathname, "/nren_workbook_test");
assert.equal(site.hostname, "127.0.0.1");
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE });
const db = new PrismaClient();
const marker = randomUUID();
const ids = [];
let user, run;
try {
  user = await db.user.create({ data: { name: "Queue tester", email: marker + "@example.invalid", role: "ADMIN", status: "ACTIVE", passwordHash: "fixture" } });
  const source = await db.newsSource.findFirstOrThrow();
  run = await db.newsRun.create({ data: { trigger: "ui-test", status: "SUCCESS" } });
  for (const [i, category] of ["Research", "Advisories", "Research"].entries()) {
    const key = marker + "-" + i;
    const row = await db.newsCandidate.create({ data: {
      sourceId: source.id, runId: run.id, publisher: source.name, title: key, originalTitle: key,
      summary: "This is a test excerpt. It describes a local test fixture.", originalSummary: "This is a test excerpt.",
      originalUrl: "https://example.org/" + key, titleKey: key, urlKey: key, category, publishedAt: new Date(), image: "/images/site/banner-ai.webp",
    } });
    ids.push(row.id);
  }
  const jwt = await new SignJWT({ uid: user.id, sv: user.sessionVersion, stage: "full" }).setProtectedHeader({ alg: "HS256" }).setExpirationTime("10m").sign(new TextEncoder().encode(process.env.SESSION_SECRET));
  const context = await browser.newContext();
  await context.addCookies([{ name: "nren_session", value: jwt, url: site.origin }]);
  const page = await context.newPage();
  const url = site.origin + "/portal/admin/news?q=" + marker + "&category=Research";
  await page.goto(url);
  const selectAll = page.getByRole("checkbox", { name: "Select all on this page" });
  assert.equal(await page.getByRole("checkbox", { name: new RegExp("^Select " + marker) }).count(), 2);
  await selectAll.check();
  await page.getByText("2 selected", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Delete selected", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  assert.ok((await dialog.innerText()).includes(marker + "-0"));
  assert.ok(!(await dialog.innerText()).includes(marker + "-1"));
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Deselect all" }).click();
  await page.getByText("0 selected", { exact: true }).waitFor();
  await selectAll.check();
  await page.locator('form[method="get"] select[name="category"]').selectOption("Advisories");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await page.waitForURL("**/news?*category=Advisories*");
  await page.getByText("0 selected", { exact: true }).waitFor();
  await selectAll.check();
  await page.getByText("1 selected", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Delete selected", exact: true }).click();
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByText(/1 article\(s\) deleted\./).first().waitFor();
  assert.equal(await db.newsCandidate.count({ where: { id: { in: ids } } }), 2);
  assert.equal(await db.newsCandidate.findUnique({ where: { id: ids[1] } }), null);
  assert.equal(await db.newsTombstone.count({ where: { titleKey: marker + "-1" } }), 1);
  console.log("Passed filtered select-all, deselection, changed filter reset, destructive confirmation, cancel and targeted deletion.");
} finally {
  await browser.close();
  await db.newsCandidate.deleteMany({ where: { id: { in: ids } } });
  await db.newsTombstone.deleteMany({ where: { titleKey: { startsWith: marker } } });
  if (run) await db.newsRun.delete({ where: { id: run.id } });
  if (user) {
    await db.auditLog.deleteMany({ where: { userId: user.id } });
    await db.user.delete({ where: { id: user.id } });
  }
  await db.$disconnect();
}
