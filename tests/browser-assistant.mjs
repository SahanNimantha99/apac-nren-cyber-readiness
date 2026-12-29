import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { SignJWT } from "jose";
import { fixture } from "./tool-analytics-fixture.mjs";
const f = await fixture(),
  original = await f.db.aiSettings.findUniqueOrThrow({ where: { id: 1 } });
assert.equal(original.enabled, false);
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE,
  args: ["--no-sandbox"],
});
const users = [];
try {
  const ctx = await browser.newContext(),
    page = await ctx.newPage();
  const account = async (role) => {
    const u = await f.account(role);
    users.push(u.id);
    return u;
  };
  const admin = await account("ADMIN"),
    editor = await account("EDITOR"),
    approver = await account("APPROVER"),
    viewer = await account("VIEWER");
  const sign = async (token) => {
    await ctx.clearCookies();
    await ctx.addCookies([
      { name: "nren_session", value: token, url: f.site.origin },
    ]);
  };
  const post = (token, data, headers) =>
    f.request("/api/assistant", token, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(data),
    });
  const ask = () => ({ id: randomUUID(), question: "Explain question 1.1" });
  assert.equal((await post(null, ask())).status, 401);
  const mfa = await new SignJWT({ uid: admin.id, sv: 0, stage: "mfa" })
    .setProtectedHeader({ alg: "HS256" })
    .sign(new TextEncoder().encode(process.env.SESSION_SECRET));
  assert.equal((await post(mfa, ask())).status, 401);
  assert.equal(
    (await post(admin.token, ask(), { Origin: "https://example.invalid" }))
      .status,
    403,
  );
  assert.equal(
    (await post(admin.token, { ...ask(), system: "private" })).status,
    400,
  );
  assert.equal((await post(admin.token, ask())).status, 503);
  await sign(admin.token);
  await page.goto(f.site + "/portal/admin/assistant");
  await page.locator('[name="key"]').fill("gsk_mock_fixture_only_000000000");
  await page.locator('[name="verified"]').check();
  await page
    .getByRole("button", { name: "Activate Free", exact: true })
    .click();
  await page
    .getByRole("status")
    .filter({ hasText: "Settings saved" })
    .first()
    .waitFor();
  // Keys must never be echoed by the admin settings page, including its RSC payload.
  assert.ok(
    !(
      await (await f.request("/portal/admin/assistant", admin.token)).text()
    ).includes("gsk_mock_fixture"),
  );
  for (const u of [admin, editor, approver, viewer]) {
    assert.equal((await f.request("/portal/assistant", u.token)).status, 200);
    if (u.role !== "ADMIN")
      assert.ok(
        [303, 307].includes(
          (await f.request("/portal/admin/assistant", u.token)).status,
        ),
      );
  }
  await sign(editor.token);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(f.site + "/portal/assistant");
  await page.getByLabel("Your question").fill("Explain question 1.1");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await page.waitForURL("**/portal/assistant?id=*");
  await page
    .getByText(/Review the evidence/)
    .first()
    .waitFor();
  const first = page.url(),
    conversationId = new URL(first).searchParams.get("id");
  assert.ok(conversationId);
  assert.ok(
    !(await page.locator("body").innerText()).includes(
      "PRIVATE_REASONING_FIXTURE",
    ),
  );
  await page
    .getByText(/Retrieved toolkit sources/)
    .first()
    .click();
  await page
    .getByRole("link", { name: /Questions & Options row .*Q1.1/ })
    .first()
    .waitFor();
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  assert.equal(
    (await post(approver.token, { ...ask(), conversationId })).status,
    404,
  );
  assert.equal(
    (await f.request("/portal/assistant?id=" + conversationId, viewer.token))
      .status,
    404,
  );
  await page.reload();
  await page
    .getByText(/Review the evidence/)
    .first()
    .waitFor();
  await page
    .getByRole("link", { name: "New conversation", exact: true })
    .click();
  await page.waitForURL("**/portal/assistant");
  await page.goBack();
  await page.waitForURL(first);
  await page
    .getByText(/Review the evidence/)
    .first()
    .waitFor();
  // Same running Next process and existing key, explicit Developer approval.
  await sign(admin.token);
  await page.goto(f.site + "/portal/admin/assistant?profile=PAID");
  await page.locator('[name="reuse"]').check();
  await page.locator('[name="verified"]').check();
  await page.locator('[name="budget"]').fill("1.00");
  await page.getByRole("button", { name: "Activate Paid Developer" }).click();
  await page
    .getByText(/Explicitly approve a positive/)
    .first()
    .waitFor();
  assert.equal((await f.db.aiSettings.findFirst()).mode, "FREE");
  await page.locator('[name="reuse"]').check();
  await page.locator('[name="verified"]').check();
  await page.locator('[name="approve"]').check();
  await page.locator('[name="budget"]').fill("1.00");
  await page.locator('[name="userDaily"]').fill("2");
  await page.locator('[name="tpm"]').fill("20000");
  await page.getByRole("button", { name: "Activate Paid Developer" }).click();
  await page
    .getByRole("status")
    .filter({ hasText: "Settings saved" })
    .first()
    .waitFor();
  await sign(editor.token);
  await page.goto(first);
  await page.getByLabel("Your question").fill("What is our next step?");
  await page.getByLabel("Your question").press("Enter");
  await page
    .getByText(/Review the evidence/)
    .nth(1)
    .waitFor();
  await page.getByRole("button", { name: "Regenerate" }).nth(1).waitFor();
  await page.getByRole("button", { name: "Regenerate" }).last().click();
  await page
    .getByText(/rolling 24-hour allowance is exhausted/)
    .first()
    .waitFor();
  const usage = await f.db.aiUsage.findMany({
    where: { userId: editor.id },
    orderBy: { createdAt: "asc" },
  });
  assert.deepEqual(
    usage.map((x) => x.mode),
    ["FREE", "PAID"],
  );
  assert.ok(
    usage.every(
      (x) => x.tokens === 120 && x.reasoning === 8 && x.status === "COMPLETE",
    ),
  );
  assert.equal(await f.db.aiMessage.count({ where: { conversationId } }), 2);
  await sign(approver.token);
  await page.goto(f.site.origin + "/portal/assistant");
  await page.getByLabel("Your question").fill("wait for cancellation");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await page
    .getByText(/Toolkit reference|General defensive guidance/)
    .first()
    .waitFor();
  await page.getByRole("button", { name: "Stop generating" }).click();
  await page.waitForURL("**/portal/assistant?id=*");
  const deadline = Date.now() + 12000;
  let stopped;
  do {
    stopped = await f.db.aiUsage.findFirst({ where: { userId: approver.id } });
    if (stopped?.status === "INTERRUPTED") break;
    await new Promise((resolve) => setTimeout(resolve, 50));
  } while (Date.now() < deadline);
  assert.equal(stopped?.status, "INTERRUPTED");
  assert.equal(stopped.input, null);
  assert.ok(stopped.tokens > 0);
  await sign(editor.token);
  await page.goto(first);
  const sample = await post(viewer.token, {
    id: randomUUID(),
    question: "provider outage",
  });
  assert.match(await sample.text(), /INTERRUPTED/);
  const limited = await post(viewer.token, {
    id: randomUUID(),
    question: "provider rate window",
  });
  assert.match(await limited.text(), /RATE_LIMITED/);
  assert.equal((await post(approver.token, ask())).status, 429);
  await page
    .locator("summary")
    .filter({ hasText: "Explain question 1.1" })
    .first()
    .click();
  await page.getByLabel("Confirm deletion", { exact: true }).check();
  await page
    .getByRole("button", { name: "Delete conversation", exact: true })
    .click();
  await page.waitForURL("**/portal/assistant");
  assert.equal(
    await f.db.aiConversation.findUnique({ where: { id: conversationId } }),
    null,
  );
  console.log(
    "PASS role and MFA gates, private history, streaming, citations, refresh/back, mobile, explicit same-key paid switch, token reconciliation, live quota, provider failure, deletion",
  );
} finally {
  await browser.close();
  await f.db.aiUsage.deleteMany({ where: { userId: { in: users } } });
  await f.db.aiSettings.update({ where: { id: 1 }, data: original });
  await f.close();
}
