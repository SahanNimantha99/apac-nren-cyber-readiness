import assert from "node:assert/strict";
import { fixture } from "./tool-analytics-fixture.mjs";
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE,
});
const f = await fixture();
try {
  const user = await f.account("ADMIN"),
    tool = await f.tool();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page
    .context()
    .addCookies([
      { name: "nren_session", value: user.token, url: f.site.origin },
    ]);
  // Exercise the actual redirect, but keep the external file transfer offline.
  let redirected;
  await page.route("**/tools/" + tool.slug + "/download*", async (route) => {
    const response = await route.fetch({ maxRedirects: 0 });
    redirected = [response.status(), response.headers().location];
    await route.fulfill({
      body: "Local tool target",
      contentType: "text/plain",
    });
  });
  await page.goto(f.site.origin + "/tools");
  const button = page.locator('a[href^="/tools/' + tool.slug + '/download"]');
  const first = await button.getAttribute("href");
  assert.ok(first.includes("request="));
  await button.click();
  await page.getByText("Local tool target").waitFor();
  assert.deepEqual(redirected, [302, tool.url]);
  await page.goto(f.site.origin + "/portal/admin/download-analytics");
  await page
    .getByRole("heading", { name: "Tool download analytics" })
    .waitFor();
  await page.getByRole("link", { name: "All download activity" }).click();
  await page.getByLabel("Tool name", { exact: true }).fill(tool.title);
  await page.getByRole("button", { name: "Apply filters" }).click();
  const row = page.getByRole("row").filter({ hasText: tool.title });
  await row.waitFor();
  assert.equal(await row.count(), 1);
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await row.getByRole("link").first().click();
  await page.getByRole("heading", { name: "Event details" }).waitFor();
  await page.goBack();
  await row.waitFor();
  await page.reload();
  await row.waitFor();
  await row.getByRole("link", { name: user.name }).click();
  await page.getByRole("heading", { name: user.name }).waitFor();
  await page.getByText("Delete this account’s analytics history").click();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Delete records" }).click();
  await page
    .getByRole("status")
    .filter({ hasText: "records deleted" })
    .waitFor();
  assert.equal(await f.db.toolAccess.count({ where: { userId: user.id } }), 0);
  console.log(
    "Passed mobile navigation, filtering, refresh, back, history and erasure.",
  );
} finally {
  await browser.close();
  await f.close();
}
