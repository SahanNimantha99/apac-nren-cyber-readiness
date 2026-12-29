// End-to-end queue context after ordinary links, browser history and mutations.
import assert from "node:assert/strict";
import { fixture } from "./tool-analytics-fixture.mjs";
const f = await fixture();
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE,
});
const root = f.site.origin + "/portal/admin/news",
  marker = f.marker;
const run = await f.db.newsRun.create({
  data: { trigger: "sort-test", status: "SUCCESS" },
});
const ids = [];
try {
  const admin = await f.account("ADMIN"),
    source = await f.db.newsSource.findFirstOrThrow();
  for (let i = 0; i < 4; i++) {
    const title = marker + "-" + i;
    const r = await f.db.newsCandidate.create({
      data: {
        runId: run.id,
        sourceId: source.id,
        publisher: source.name,
        title,
        originalTitle: title,
        summary: "This is a local review fixture. The team checked its source.",
        originalSummary: "Fixture.",
        originalUrl: "https://example.org/" + title,
        urlKey: title,
        titleKey: title,
        category: "Research",
        image: "/images/site/banner-ai.webp",
        publishedAt: new Date(Date.now() - (3 - i) * 86400000),
        collectedAt: new Date(Date.now() - i * 3600000),
      },
    });
    ids.push(r.id);
  }
  const ctx = await browser.newContext();
  await ctx.addCookies([
    { name: "nren_session", value: admin.token, url: f.site.origin },
  ]);
  const page = await ctx.newPage();
  await page.goto(root + "?q=" + marker + "&category=Research");
  const sort = page.getByLabel("Sort by");
  assert.deepEqual(await sort.locator("option").allTextContents(), [
    "Publication date – newest first",
    "Publication date – oldest first",
    "Collection date – newest first",
    "Collection date – oldest first",
  ]);
  assert.equal(await sort.inputValue(), "published-desc");
  await sort.selectOption("collected-asc");
  await page.getByRole("button", { name: "Apply filters" }).click();
  const state = async (status = "PENDING") => {
    await page.waitForURL(
      (u) =>
        u.pathname === "/portal/admin/news" &&
        u.searchParams.get("sort") === "collected-asc" &&
        u.searchParams.get("status") === status &&
        u.searchParams.get("q") === marker &&
        u.searchParams.get("category") === "Research",
    );
    assert.equal(await sort.inputValue(), "collected-asc");
  };
  await state();
  await page
    .getByText("Original publication date ·", { exact: false })
    .first()
    .waitFor();
  await page.getByText("Collection date ·", { exact: false }).first().waitFor();
  await page
    .getByRole("link", { name: "Preview for approval" })
    .first()
    .click();
  await page
    .getByRole("heading", { name: "Preview for publication" })
    .waitFor();
  await page.locator("#main").getByRole("link", { name: "Review queue", exact: true }).click();
  await state();
  await page.reload();
  await state();
  await page
    .getByRole("link", { name: "Preview for approval" })
    .first()
    .click();
  await page.getByRole("checkbox", {name: /I reviewed this story/}).check();
  await page
    .getByRole("button", { name: "Publish story", exact: true })
    .click();
  await state();
  await page
    .getByRole("status")
    .filter({ hasText: /publish/i })
    .first()
    .waitFor();
  await page
    .getByRole("button", { name: "Reject", exact: true })
    .first()
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Reject", exact: true })
    .click();
  await page
    .getByRole("status")
    .filter({ hasText: /reject/i })
    .first()
    .waitFor();
  await state();
  await page.getByRole("link", { name: /Rejected \(1\)/ }).click();
  await state("REJECTED");
  await page.getByRole("link", { name: "Preview article" }).click();
  await page.getByRole("heading", { name: "Article preview" }).waitFor();
  await page.goBack();
  await state("REJECTED");
  await page.getByRole("link", { name: /Pending \(2\)/ }).click();
  await state();
  await page.getByLabel("Select all on this page").check();
  await page.getByRole("button", { name: "Preview for bulk approval" }).click();
  await page.locator("#main").getByRole("link", { name: "Review queue", exact: true }).click();
  await state();
  await page.getByLabel("Select all on this page").check();
  await page.getByRole("button",{name:"Preview for bulk approval"}).click();
  await page.getByLabel(/I reviewed all 2 stories/).check();
  await page.getByRole("button",{name:"Publish all previewed stories"}).click();
  await state();
  await page.getByRole("status").filter({hasText:/Published 2 article/}).first().waitFor();
  const rows = await f.db.newsCandidate.findMany({
    where: { id: { in: ids } },
    orderBy: { collectedAt: "asc" },
  });
  assert.deepEqual(
    rows.map((r) => r.status),
    ["APPROVED", "REJECTED", "APPROVED","APPROVED"],
  );
  console.log(
    "PASS sort dropdown, both UTC dates, search/category/status persistence, preview, publication, rejection, bulk-preview return, reload and back",
  );
} finally {
  await browser.close();
  const rows = await f.db.newsCandidate.findMany({
    where: { runId: run.id },
    select: { postId: true },
  });
  await f.db.newsCandidate.deleteMany({ where: { runId: run.id } });
  await f.db.newsPost.deleteMany({
    where: { id: { in: rows.map((r) => r.postId).filter(Boolean) } },
  });
  await f.db.newsRun.delete({ where: { id: run.id } });
  await f.close();
}
