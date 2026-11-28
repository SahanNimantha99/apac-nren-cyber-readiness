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
  const response = await page.goto(url);
  assert.equal(response?.status(), 200, `News queue returned ${response?.status()} at ${page.url()}`);
  assert.equal(new URL(page.url()).pathname, "/portal/admin/news", `Admin session redirected to ${page.url()}`);
  const selectAll = page.getByRole("checkbox", { name: "Select all on this page" });
  const researchRows = page.getByRole("checkbox", { name: new RegExp("^Select " + marker) });
  // Server-rendered queue content may arrive after the initial page load in slow CI browsers.
  // Waiting for the second row also distinguishes slow rendering from an empty queue.
  try {
    await researchRows.nth(1).waitFor({ state: "attached", timeout: 20_000 });
  } catch (error) {
    const body = (await page.locator("body").innerText()).slice(0, 1200);
    throw new Error(`Expected two filtered news rows; found ${await researchRows.count()} at ${page.url()}. Page text: ${body}`, { cause: error });
  }
  assert.equal(await researchRows.count(), 2);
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
  // Verify the exact selection before submitting the destructive action.
  await dialog.waitFor({ state: "visible" });
  assert.ok((await dialog.innerText()).includes(marker + "-1"));
  assert.equal(await dialog.locator('input[name="id"]').count(), 1);
  assert.equal(await dialog.locator('input[name="id"]').inputValue(), ids[1]);
  const actionEvents = [];
  const record = (event) => { if (actionEvents.length < 30) actionEvents.push(event); };
  const safePath = (url) => new URL(url).pathname;
  page.on("request", req => {
    if (req.method() === "POST") record({ type: "POST", path: safePath(req.url()) });
  });
  page.on("response", res => {
    if (res.request().method() === "POST") record({ type: "response", path: safePath(res.url()), status: res.status() });
  });
  page.on("requestfailed", req => {
    if (req.method() === "POST") record({ type: "failed", path: safePath(req.url()), error: req.failure()?.errorText });
  });
  page.on("pageerror", error => record({ type: "pageerror", message: error.message.slice(0, 300) }));
  try {
    await dialog.getByRole("button", { name: "Delete", exact: true }).click();
    await page.getByText(/1 article\(s\) deleted\./).first().waitFor();
  } catch (error) {
    const state = await db.newsCandidate.findMany({ where: { id: { in: ids } }, select: { id: true, status: true, revised: true } });
    const tombstones = await db.newsTombstone.count({ where: { titleKey: marker + "-1" } });
    const notice = await page.getByRole("status").allTextContents().catch(() => []);
    const body = await page.locator("body").innerText({ timeout: 3000 }).catch(() => "Unavailable");
    console.error("News deletion diagnostics:", JSON.stringify({
      url: page.url(), targetId: ids[1], targetStillExists: state.some(row => row.id === ids[1]),
      remainingFixtures: state, tombstones, notice, actionEvents, pageText: body.slice(0, 2000),
    }, null, 2));
    throw error;
  }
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
