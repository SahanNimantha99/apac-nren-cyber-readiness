import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fixture } from "./tool-analytics-fixture.mjs";

const f = await fixture(),
  { db, request } = f,
  root = "/portal/admin/download-analytics";
try {
  const file = await f.tool(),
    checker = await f.tool(true);
  const accounts = [];
  for (const role of ["ADMIN", "EDITOR", "APPROVER", "VIEWER"])
    accounts.push(await f.account(role));
  const [admin, editor] = accounts;
  const path = "/tools/" + file.slug + "/download";
  const count = () => db.toolAccess.count({ where: { toolId: file.id } });
  for (const options of [
    { method: "HEAD" },
    { headers: { purpose: "prefetch" } },
  ])
    assert.equal((await request(path, null, options)).status, 302);
  assert.equal(await count(), 0);
  const key = randomUUID(),
    reqURL = path + "?request=" + key;
  const attempts = await Promise.all(
    Array.from({ length: 5 }, () =>
      request(reqURL, null, {
        headers: {
          "x-forwarded-for": "8.8.8.8",
          "x-toolkit-internal-download-handle": "forged",
        },
      }),
    ),
  );
  assert.ok(
    attempts.every(
      (r) => r.status === 302 && r.headers.get("location") === file.url,
    ),
  );
  assert.equal(
    await count(),
    1,
    "Enable the documented test policy in the disposable app",
  );
  const anonymous = await db.toolAccess.findFirstOrThrow({
    where: { toolId: file.id },
  });
  assert.equal(anonymous.authenticated, false);
  assert.equal(anonymous.name, null);
  assert.equal(anonymous.ip, null);
  for (const u of accounts) {
    await request(path, u.token);
    const event = await db.toolAccess.findFirstOrThrow({
      where: { toolId: file.id, userId: u.id },
    });
    assert.deepEqual(
      [event.role, event.name, event.email, event.nren, event.kind],
      [
        u.role,
        u.name,
        u.email,
        u.nrenId ? f.nren.name : null,
        "Download request",
      ],
    );
    const history = await request(
      root + "?view=users&user=" + u.id,
      admin.token,
    );
    assert.equal(history.status, 200);
    assert.ok((await history.text()).includes(file.title));
    if (u.role !== "ADMIN")
      assert.ok(
        [303, 307].includes(
          (await request(root + "?event=" + event.id, u.token)).status,
        ),
      );
  }
  assert.equal(
    (await db.tool.findUniqueOrThrow({ where: { id: file.id } })).downloads,
    5,
  );
  await request("/tools/" + checker.slug + "/download", editor.token);
  assert.equal(
    (await db.toolAccess.findFirstOrThrow({ where: { toolId: checker.id } }))
      .kind,
    "Checker launch",
  );
  const seed = {
    toolId: file.id,
    toolKey: file.id,
    toolName: file.title,
    kind: "Download request",
    authenticated: false,
    device: "tablet",
    country: "Sri Lanka",
    expiresAt: new Date(Date.now() + 86400000),
  };
  await db.toolAccess.createMany({
    data: Array.from({ length: 26 }, () => ({ ...seed })),
  });
  const query =
    root +
    "?view=activity&tool=" +
    encodeURIComponent(file.title) +
    "&device=tablet&country=Sri&sort=oldest";
  const list = await (await request(query, admin.token)).text();
  assert.ok(
    list.includes("Page 1 of 2") ||
      list.replace(/<!--.*?-->/gs, "").includes("Page 1 of 2"),
  );
  assert.ok(
    (await (await request(query + "&page=2", admin.token)).text()).includes(
      file.title,
    ),
  );
  const event = await db.toolAccess.update({
    where: { id: anonymous.id },
    data: { ip: "8.8.4.4", ipExpiresAt: new Date(Date.now() + 86400000) },
  });
  const detail = await (
    await request(root + "?event=" + event.id, admin.token)
  ).text();
  assert.ok(detail.includes("8.8.4.0/24"));
  assert.ok(!detail.includes("8.8.4.4"));
  const reveal = root + "/reveal?id=" + event.id;
  assert.ok(
    [401, 403, 307].includes(
      (await request(reveal, null, { method: "POST" })).status,
    ),
  );
  for (const u of accounts.slice(1))
    assert.equal(
      (await request(reveal, u.token, { method: "POST" })).status,
      403,
    );
  assert.equal(
    (
      await request(reveal, admin.token, {
        method: "POST",
        headers: { Origin: "https://example.invalid" },
      })
    ).status,
    403,
  );
  assert.equal(
    await (await request(reveal, admin.token, { method: "POST" })).text(),
    "8.8.4.4",
  );
  assert.equal(
    await db.auditLog.count({
      where: { action: "analytics.ip.reveal", target: event.id },
    }),
    1,
  );
  function actionForm(html, field) {
    const form = [...html.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/g)]
      .map((m) => m[0])
      .find((s) => s.includes('name="' + field + '"'));
    const action = form?.match(/name="(\$ACTION_ID_[^"]+)"/)?.[1];
    assert.ok(action, field);
    const body = new FormData();
    body.set(action, "");
    return body;
  }
  const search = actionForm(list, "address");
  search.set("address", "8.8.4.4");
  search.set("view", "activity");
  for (const u of accounts.slice(1)) {
    await request(root, u.token, { method: "POST", body: search });
    assert.equal(
      await db.auditLog.count({
        where: { userId: u.id, action: "analytics.ip.search" },
      }),
      0,
    );
  }
  const found = await request(root, admin.token, {
    method: "POST",
    body: search,
  });
  assert.equal(found.status, 303);
  const next = found.headers.get("location");
  assert.ok(next.includes("network=") && !next.includes("8.8.4.4"));
  assert.ok(
    (await (await request(next, admin.token)).text()).includes("8.8.4.0/24"),
  );
  assert.equal(
    await db.auditLog.count({
      where: { userId: admin.id, action: "analytics.ip.search" },
    }),
    1,
  );
  const body = actionForm(detail, "confirm");
  body.set("confirm", "yes");
  body.set("scope", "event");
  body.set("id", event.id);
  for (const u of accounts.slice(1)) {
    await request(root, u.token, { method: "POST", body });
    assert.ok(await db.toolAccess.findUnique({ where: { id: event.id } }));
  }
  assert.equal(
    (await request(root, admin.token, { method: "POST", body })).status,
    303,
  );
  assert.equal(await db.toolAccess.count({ where: { id: event.id } }), 0);
  const history = await (
    await request(root + "?view=users&user=" + editor.id, admin.token)
  ).text();
  const erase = actionForm(history, "confirm");
  erase.set("confirm", "yes");
  erase.set("scope", "account");
  erase.set("id", editor.id);
  await request(root, admin.token, { method: "POST", body: erase });
  assert.equal(await db.toolAccess.count({ where: { userId: editor.id } }), 0);
  // Simulate a failed analytics INSERT in the explicitly guarded disposable database.
  const guard = "test_tool_analytics_reject_insert";
  const before = (await db.tool.findUniqueOrThrow({ where: { id: file.id } }))
    .downloads;
  await db.$executeRawUnsafe(
    'ALTER TABLE "ToolAccess" ADD CONSTRAINT ' +
      guard +
      ' CHECK ("toolKey" <> \'' +
      file.id +
      "') NOT VALID",
  );
  try {
    assert.equal((await request(path)).status, 302);
    assert.equal(
      (await db.tool.findUniqueOrThrow({ where: { id: file.id } })).downloads,
      before + 1,
    );
  } finally {
    await db.$executeRawUnsafe(
      'ALTER TABLE "ToolAccess" DROP CONSTRAINT ' + guard,
    );
  }
  const old = await db.toolAccess.create({
    data: { ...seed, expiresAt: new Date(0) },
  });
  const ip = await db.toolAccess.create({
    data: { ...seed, ip: "8.8.8.8", ipExpiresAt: new Date(0) },
  });
  assert.equal(
    (
      await request(root + "/reveal?id=" + ip.id, admin.token, {
        method: "POST",
      })
    ).status,
    404,
  );
  assert.equal(
    (await request(root + "?event=" + old.id, admin.token)).status === 404 ||
      !(
        await (await request(root + "?event=" + old.id, admin.token)).text()
      ).includes("Reveal full IP"),
    true,
  );
  const { purge } = await import("../src/lib/download-analytics/runtime.ts");
  await purge();
  assert.equal(await db.toolAccess.count({ where: { id: old.id } }), 0);
  assert.equal(
    (await db.toolAccess.findUniqueOrThrow({ where: { id: ip.id } })).ip,
    null,
  );
  console.log(
    "Passed roles, anonymous, counter, retries, checker, filters, history, privacy, erasure, retention and fallback.",
  );
} finally {
  await f.close();
}
