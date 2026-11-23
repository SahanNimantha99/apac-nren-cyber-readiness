import test from "node:test";
import { reserveMail } from "../src/lib/security-news/mail-budget";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { db } from "../src/lib/db";
import { collect } from "../src/lib/security-news/collector";
import { enqueue, flushNewsMail } from "../src/lib/security-news/delivery";
import {
  moderate,
  previewTicket,
  repairDraft,
} from "../src/lib/security-news/review";

test("scheduled and manual collection, moderation and outbox against PostgreSQL", async (t) => {
  const url = new URL(process.env.DATABASE_URL!);
  assert.ok(
    ["127.0.0.1", "localhost"].includes(url.hostname) &&
      url.pathname === "/nren_workbook_test",
  );
  // A previous interrupted test may have simulated future collection days.
  const latest = await db.newsRun.findFirst({ orderBy: { startedAt: "desc" } });
  const now = new Date(Math.max(Date.now(), latest ? +latest.startedAt + 86400000 : 0));
  now.setUTCHours(12, 0, 0, 0);
  const runTimes = [0, 600000, 86400000, 2 * 86400000].map(offset => new Date(+now + offset));
  const quotaDay = new Date().toISOString().slice(0, 10);
  const usage = await db.mailUsage.findUnique({ where: { day: quotaDay } });
  if (!process.env.SESSION_SECRET) {
    process.env.SESSION_SECRET = "fixture-only-secret-for-local-news-tests";
    t.after(() => { delete process.env.SESSION_SECRET; });
  }
  const xml = readFileSync("tests/fixtures/security-news.xml", "utf8").replace(
    "Thu, 19 Nov 2026 12:00:00 GMT",
    now.toUTCString(),
  );
  const form = (values: Record<string, string>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(values)) f.set(k, v);
    return f;
  };
  const base = await db.newsSettings.findUniqueOrThrow({ where: { id: 1 } });
  const sources = await db.newsSource.findMany({ where: { enabled: true } });
  const users: { id: string }[] = [];
  const ids: string[] = [];
  const originalFetch = global.fetch,
    oldKey = process.env.RESEND_API_KEY,
    oldFrom = process.env.MAIL_FROM;
  try {
    for (const [role, status] of [
      ["ADMIN", "ACTIVE"],
      ["VIEWER", "ACTIVE"],
      ["ADMIN", "DISABLED"],
    ]) {
      users.push(
        await db.user.create({
          data: {
            name: "Fixture",
            passwordHash: "fixture",
            email: role + status + "@example.invalid",
            role,
            status,
          },
        }),
      );
    }
    await db.newsSource.updateMany({ data: { enabled: false } });
    for (const name of ["good", "bad"])
      ids.push(
        (
          await db.newsSource.create({
            data: {
              name,
              url: "https://" + name + ".example.org",
              category: "Education",
            },
          })
        ).id,
      );
    await db.newsSettings.update({
      where: { id: 1 },
      data: { enabled: true, dailyLimit: 2, nextRun: new Date(0) },
    });
    const many = xml.replace(
      "</channel>",
      [1, 2, 3]
        .map((n) =>
          xml
            .slice(xml.indexOf("<item>"), xml.indexOf("</item>") + 7)
            .replace(
              "tests recovery procedures",
              "tests recovery procedures " + n,
            )
            .replace("/exercise<", "/exercise" + n + "<"),
        )
        .join("") + "</channel>",
    );
    const load = async (url: string) => {
      if (url.includes("bad")) throw Error("fixture");
      return many;
    };
    const before = await db.newsPost.count();
    const runs = await Promise.all([collect(now, load), collect(now, load)]);
    assert.deepEqual(runs.filter(Boolean), [{ status: "PARTIAL", added: 2 }]);
    const rows = await db.newsCandidate.findMany({
      where: { sourceId: { in: ids } },
    });
    assert.equal(rows.length, 2);
    assert.ok(rows.some((r) => r.similarIds.length));
    assert.equal(await db.newsPost.count(), before);
    const daily = await db.newsDelivery.findMany({
      where: { event: { startsWith: "digest:" } },
    });
    assert.ok(daily.some((d) => d.userId === users[0].id));
    assert.ok(
      !daily.some((d) => users.slice(1).some((u) => u.id === d.userId)),
    );
    await db.$transaction((tx) =>
      enqueue(tx, daily[0].event, "duplicate", "duplicate"),
    );
    assert.equal(
      await db.newsDelivery.count({
        where: { event: daily[0].event, userId: users[0].id },
      }),
      1,
    );
    const selected = rows.map(({ id, revised }) => ({ id, revised }));
    const admin = users[0].id,
      ticket = previewTicket(admin, selected);
    await assert.rejects(
      moderate(users[1].id, form({ op: "approve", confirm: "yes", ticket })),
    );
    await assert.rejects(moderate(admin, form({ op: "approve", ticket })));
    await assert.rejects(
      moderate(
        admin,
        form({ op: "approve", confirm: "yes", ticket: "unsigned" }),
      ),
    );
    await moderate(
      admin,
      form({
        op: "edit",
        id: rows[1].id,
        revised: "0",
        title: rows[1].title,
        summary: rows[1].summary,
        category: "Education",
        image: rows[1].image,
      }),
    );
    await assert.rejects(
      moderate(admin, form({ op: "approve", confirm: "yes", ticket })),
    );
    assert.equal(await db.newsPost.count(), before);
    selected[1].revised++;
    await moderate(
      admin,
      form({
        op: "approve",
        confirm: "yes",
        ticket: previewTicket(admin, selected),
      }),
    );
    assert.equal(
      await db.newsPost.count({
        where: {
          published: true,
          candidate: { id: { in: rows.map((r) => r.id) } },
        },
      }),
      2,
    );
    const bulk = (op: string, selected: { id: string; revised: number }[]) => {
      const f = form({ op, confirm: "yes" });
      for (const row of selected) {
        f.append("id", row.id);
        f.append("revised", String(row.revised));
      }
      return f;
    };
    const fresh = () =>
      db.newsCandidate.findMany({
        where: { id: { in: rows.map((x) => x.id) } },
      });
    const published = await fresh();
    await assert.rejects(moderate(users[1].id, bulk("delete", published)));
    await moderate(admin, bulk("unpublish", published));
    await moderate(admin, bulk("reject", await fresh()));
    await moderate(admin, bulk("restore", await fresh()));
    await moderate(
      admin,
      form({
        op: "approve",
        confirm: "yes",
        ticket: previewTicket(admin, await fresh()),
      }),
    );
    await moderate(admin, bulk("delete", await fresh()));
    assert.equal((await fresh()).length, 0);
    assert.equal(await db.newsPost.count(), before);
    await db.newsSettings.update({
      where: { id: 1 },
      data: { enabled: false, nextRun: new Date(0) },
    });
    assert.equal(await collect(new Date(+now + 600000), load), undefined);
    await db.newsSettings.update({
      where: { id: 1 },
      data: { requestedAt: now },
    });
    assert.deepEqual(await collect(new Date(+now + 600000), load), {
      status: "PARTIAL",
      added: 0,
    });
    assert.equal(
      await db.newsDelivery.count({
        where: { event: { startsWith: "failure:" }, userId: admin },
      }),
      1,
    );
    const later = new Date(+now + 86400000);
    await db.newsSettings.update({
      where: { id: 1 },
      data: { requestedAt: later },
    });
    assert.deepEqual(await collect(later, async () => many), {
      status: "SUCCESS",
      added: 2,
    });
    assert.equal(
      await db.newsSource.count({
        where: { id: { in: ids }, failureSince: { not: null } },
      }),
      0,
    );
    const pending = await db.newsCandidate.findMany({
      where: { status: "PENDING", sourceId: { in: ids } },
    });
    await db.newsCandidate.update({
      where: { id: pending[0].id },
      data: { summary: "Old truncated summary […]" },
    });
    const repairTicket = previewTicket(admin, [pending[0]], "repair");
    await moderate(
      admin,
      form({ op: "repair", ticket: repairTicket, confirm: "yes" }),
    );
    const fixed = await db.newsCandidate.findUniqueOrThrow({
      where: { id: pending[0].id },
    });
    assert.equal(repairDraft(fixed), null);
    assert.equal(fixed.summary, pending[0].summary);
    assert.equal(
      repairDraft({ ...fixed, revised: 2, summary: "Manual editorial text." }),
      null,
    );
    await assert.rejects(
      moderate(
        admin,
        form({ op: "repair", ticket: repairTicket, confirm: "yes" }),
      ),
    );
    await moderate(
      admin,
      form({ op: "reject", confirm: "yes", id: pending[0].id, revised: "1" }),
    );
    await db.newsCandidate.update({
      where: { id: pending[1].id },
      data: { collectedAt: new Date(+now - 31 * 86400000) },
    });
    await collect(later, load);
    assert.equal(
      (
        await db.newsCandidate.findUniqueOrThrow({
          where: { id: pending[1].id },
        })
      ).status,
      "EXPIRED",
    );
    process.env.RESEND_API_KEY = "fixture";
    process.env.MAIL_FROM = "fixture@example.invalid";
    const keys: string[] = [];
    global.fetch = async (_url, init) => {
      keys.push(new Headers(init?.headers).get("Idempotency-Key")!);
      return new Response(null, { status: 200 });
    };
    await flushNewsMail();
    await flushNewsMail();
    assert.ok(keys.length >= 2);
    assert.equal(new Set(keys).size, keys.length);
    await db.newsSettings.update({
      where: { id: 1 },
      data: { enabled: true, nextRun: later },
    });
    const oldCount = await db.newsDelivery.count({
      where: { event: { startsWith: "digest:" } },
    });
    await collect(new Date(+later + 86400000), async () => many);
    assert.equal(
      await db.newsDelivery.count({
        where: { event: { startsWith: "digest:" } },
      }),
      oldCount,
    );
    const quotaDate = new Date("2040-06-10T00:00:00Z");
    await db.mailUsage.upsert({
      where: { day: "2040-06-10" },
      create: { day: "2040-06-10", attempts: 74 },
      update: { attempts: 74 },
    });
    assert.ok(await reserveMail(true, quotaDate));
    assert.equal(await reserveMail(true, quotaDate), false);
    assert.ok(await reserveMail(false, quotaDate));
    await db.mailUsage.delete({ where: { day: "2040-06-10" } });
  } finally {
    global.fetch = originalFetch;
    if (oldKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = oldKey;
    if (oldFrom === undefined) delete process.env.MAIL_FROM;
    else process.env.MAIL_FROM = oldFrom;
    const created = await db.newsCandidate.findMany({
      where: { sourceId: { in: ids } },
      select: { postId: true, runId: true },
    });
    await db.newsTombstone.deleteMany({ where: { sourceId: { in: ids } } });
    await db.newsCandidate.deleteMany({ where: { sourceId: { in: ids } } });
    await db.newsPost.deleteMany({
      where: {
        id: { in: created.flatMap((x) => (x.postId ? [x.postId] : [])) },
      },
    });
    await db.newsSource.deleteMany({ where: { id: { in: ids } } });
    await db.newsSource.updateMany({
      where: { id: { in: sources.map((s) => s.id) } },
      data: { enabled: true },
    });
    await db.newsSettings.update({ where: { id: 1 }, data: base });
    await db.newsDelivery.deleteMany({
      where: { userId: { in: users.map((u) => u.id) } },
    });
    await db.auditLog.deleteMany({
      where: { userId: { in: users.map((u) => u.id) } },
    });
    await db.user.deleteMany({ where: { id: { in: users.map((u) => u.id) } } });
    await db.newsRun.deleteMany({ where: { startedAt: { in: runTimes } } });
    if (usage) {
      await db.mailUsage.update({ where: { day: quotaDay }, data: { attempts: usage.attempts } });
    } else {
      await db.mailUsage.deleteMany({ where: { day: quotaDay } });
    }
    await db.$disconnect();
  }
});
