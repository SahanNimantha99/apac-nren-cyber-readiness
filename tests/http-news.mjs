// Exercise the built Next application against disposable PostgreSQL without sending mail.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { SignJWT } from "jose";

const url = new URL(process.env.DATABASE_URL),
  site = new URL(process.env.SITE_URL);
assert.equal(url.pathname, "/nren_workbook_test");
assert.equal(url.hostname, "127.0.0.1");
assert.equal(site.hostname, "127.0.0.1");
const db = new PrismaClient(),
  key = new TextEncoder().encode(process.env.SESSION_SECRET),
  marker = randomUUID();
const users = [];
const request = (path, cookie = "", init = {}) =>
  fetch(new URL(path, site), {
    redirect: "manual",
    ...init,
    headers: { Cookie: cookie, Origin: site.origin },
  });
async function html(path, cookie = "") {
  const r = await request(path, cookie);
  assert.equal(r.status, 200, path);
  return r.text();
}
async function session(role) {
  const u = await db.user.create({
    data: {
      name: "News HTTP test",
      role,
      email: randomUUID() + "@example.invalid",
      status: "ACTIVE",
      passwordHash: "fixture",
    },
  });
  users.push(u.id);
  return (
    "nren_session=" +
    (await new SignJWT({ uid: u.id, sv: u.sessionVersion, stage: "full" })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("5m")
      .sign(key))
  );
}
let row, run, post;
try {
  const admin = await session("ADMIN"),
    viewer = await session("VIEWER"),
    root = "/portal/admin/news";
  assert.ok([303, 307].includes((await request(root)).status));
  assert.ok([303, 307].includes((await request(root, viewer)).status));
  for (const view of ["queue", "sources", "history", "delivery"])
    assert.match(
      await html(root + "?view=" + view, admin),
      /Cybersecurity news/i,
    );
  const rendered = await html(root,admin);
  const fetchForm = [...rendered.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/g)].map(m=>m[0]).find(f=>f.includes('value="fetch"'));
  const fetchAction=fetchForm?.match(/name="(\$ACTION_ID_[^"]+)"/)?.[1];
  assert.ok(fetchAction,"Expected the manual request form");
  async function requestPickup(cookie){
    const data=new FormData();data.set(fetchAction,"");data.set("op","fetch");
    return request(root,cookie,{method:"POST",body:data});
  }
  const initial=await db.newsSettings.findUniqueOrThrow({where:{id:1}});
  try {
    await requestPickup(viewer);
    assert.equal((await db.newsSettings.findUniqueOrThrow({where:{id:1}})).requestedAt?.getTime(),initial.requestedAt?.getTime());
    await requestPickup(admin);
    const queued=await db.newsSettings.findUniqueOrThrow({where:{id:1}});
    assert.ok(queued.requestedAt);
    await requestPickup(admin);
    assert.equal((await db.newsSettings.findUniqueOrThrow({where:{id:1}})).requestedAt.getTime(),queued.requestedAt.getTime());
    assert.match(await html(root,admin),/request queued/i);
  } finally {await db.newsSettings.update({where:{id:1},data:{requestedAt:initial.requestedAt}});}
  const source = await db.newsSource.findFirstOrThrow();
  run = await db.newsRun.create({
    data: { trigger: "http-test", status: "SUCCESS" },
  });
  row = await db.newsCandidate.create({
    data: {
      sourceId: source.id,
      runId: run.id,
      publisher: source.name,
      title: marker,
      originalTitle: marker,
      summary: "This is a local test. An admin reviewed this sample.",
      originalSummary: "Local sample.",
      originalUrl: "https://example.org/local",
      titleKey: marker,
      urlKey: marker,
      category: "Research",
      image: "/images/site/banner-ai.webp",
      publishedAt: new Date(),
    },
  });
  assert.ok(!(await html("/news?tab=cybersecurity")).includes(marker));
  assert.ok(!(await html("/")).includes(marker));
  const maintenance=await html(root+"?view=maintenance",admin);
  assert.ok(maintenance.includes(marker) && maintenance.includes("Proposed") && maintenance.includes("Current"));
  const preview = await html(root + "/preview?id=" + row.id, admin);
  assert.ok(preview.includes(marker));
  const action = preview.match(
    /<form[^>]*>[\s\S]*?<input[^>]*name="(\$ACTION_ID_[^"]+)"[^>]*\/>\s*<input[^>]*name="op"[^>]*value="approve"/,
  )?.[1];
  const ticket = preview.match(/name="ticket"[^>]*value="([^"]+)"/)?.[1];
  assert.ok(action && ticket, "Expected the rendered approval form");
  const submit = async (cookie) => {
    const form = new FormData();
    form.set(action, "");
    form.set("ticket", ticket);
    form.set("op", "approve");
    form.set("confirm", "yes");
    return request(root + "/preview", cookie, { method: "POST", body: form });
  };
  await submit(viewer);
  assert.equal(
    (await db.newsCandidate.findUniqueOrThrow({ where: { id: row.id } }))
      .status,
    "PENDING",
  );
  await submit(admin);
  const approved = await db.newsCandidate.findUniqueOrThrow({
    where: { id: row.id },
    include: { post: true },
  });
  post = approved.post;
  assert.equal(approved.status, "APPROVED");
  assert.ok((await html("/news?tab=cybersecurity")).includes(marker));
  assert.ok((await html("/")).includes(marker));
  assert.ok(!(await html("/news")).includes(marker));
  assert.match(await html("/news/" + post.slug), /Read Original Article/);
  const deletion = new FormData();
  for (const [key, value] of Object.entries({
    [action]: "",
    op: "delete",
    confirm: "yes",
    id: row.id,
    revised: String(approved.revised),
  }))
    deletion.set(key, value);
  await request(root, admin, { method: "POST", body: deletion });
  assert.equal(await db.newsCandidate.count({ where: { id: row.id } }), 0);
  row = null;
  assert.equal((await request("/news/" + post.slug)).status, 404);
  for (const page of ["/", "/news?tab=cybersecurity", root])
    assert.ok(!(await html(page, page === root ? admin : "")).includes(marker));
  await db.newsTombstone.delete({ where: { urlKey: marker } });
  console.log(
    "Passed served admin pages, restricted server action, preview-to-publication, public tabs, homepage and article.",
  );
} finally {
  if (row) {
    const c = await db.newsCandidate.delete({ where: { id: row.id } });
    if (c.postId) await db.newsPost.delete({ where: { id: c.postId } });
  }
  if (run) await db.newsRun.delete({ where: { id: run.id } });
  await db.auditLog.deleteMany({ where: { userId: { in: users } } });
  await db.user.deleteMany({ where: { id: { in: users } } });
  await db.$disconnect();
}
