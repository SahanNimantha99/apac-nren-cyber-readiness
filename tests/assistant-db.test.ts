import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../src/lib/db";
import { reserve, retrieve } from "../src/lib/assistant/admission";
import { configure } from "../src/lib/assistant/configure";
import { defaults, type Mode } from "../src/lib/assistant/policy";
import type { Prisma } from "@prisma/client";
const url = new URL(process.env.DATABASE_URL || "postgresql://invalid");
assert.equal(url.hostname, "127.0.0.1");
assert.equal(url.pathname, "/nren_workbook_test");
test("atomic admissions and account upgrade on the existing Groq key", async () => {
  const original = await db.aiSettings.findUniqueOrThrow({ where: { id: 1 } });
  assert.equal(original.enabled, false);
  assert.equal(original.mode, "FREE");
  const ids: string[] = [],
    users: string[] = [];
  const account = async (role: string) => {
    const u = await db.user.create({
      data: {
        name: "Test " + role,
        email: randomUUID() + "@example.invalid",
        passwordHash: "fixture",
        role,
        status: "ACTIVE",
      },
    });
    users.push(u.id);
    return u.id;
  };
  const admin = await account("ADMIN"),
    editor = await account("EDITOR"),
    other = await account("APPROVER"),
    viewer = await account("VIEWER");
  const config = async (
    mode: Mode,
    patch: Record<string, string>,
    actor = admin,
  ) => {
    const s = await db.aiSettings.findUniqueOrThrow({ where: { id: 1 } }),
      f = new FormData();
    for (const [k, v] of Object.entries({
      ...defaults,
      profile: mode,
      retentionDays: 90,
      revision: s.revision,
      intent: "save",
      ...patch,
    }))
      f.set(k, String(v));
    await configure(actor, f, (v) => "fixture-seal:" + v);
  };
  const request = async (
    user = editor,
    q = "Explain question 1.1",
    conversation?: string,
  ) => {
    const id = randomUUID();
    ids.push(id);
    return reserve(user, id, q, conversation);
  };
  try {
    await assert.rejects(request(), /unavailable/);
    await assert.rejects(
      config(
        "PAID",
        { intent: "activate", approve: "yes", budget: "5" },
        viewer,
      ),
      /Administrator/,
    );
    await config("FREE", {
      intent: "activate",
      verified: "yes",
      key: "gsk_synthetic_example_fixture",
    });
    const [result1, result2] = await Promise.allSettled([
      request(),
      request(other),
    ]);
    const all = [result1, result2];
    assert.equal(all.filter((x) => x.status === "fulfilled").length, 1);
    assert.match(
      String(all.find((x) => x.status === "rejected")?.reason),
      /busy/,
    );
    const job = all.find((x) => x.status === "fulfilled")!.value;
    const owner = (
      await db.aiUsage.findUniqueOrThrow({ where: { id: job.id } })
    ).userId!;
    assert.equal(job.sources[0]?.label.includes("Q1.1"), true);
    await db.aiUsage.update({
      where: { id: job.id },
      data: { status: "COMPLETE", tokens: 100 },
    });
    await db.aiMessage.update({
      where: { id: job.id },
      data: { answer: "Fixture answer", status: "COMPLETE" },
    });
    await assert.rejects(reserve(owner, job.id, "Hello"), /already/);
    await assert.rejects(
      request(viewer, "Continue", job.conversationId),
      /unavailable/,
    );
    for (const bad of [
      { budget: "0", approve: "yes" },
      { budget: "5", approve: "no" },
      { budget: "-1", approve: "yes" },
    ])
      await assert.rejects(
        config("PAID", {
          intent: "activate",
          reuse: "yes",
          verified: "yes",
          ...bad,
        }),
        /budget/,
      );
    assert.equal(
      (await db.aiSettings.findUniqueOrThrow({ where: { id: 1 } })).mode,
      "FREE",
    );
    await config("PAID", {
      intent: "activate",
      reuse: "yes",
      verified: "yes",
      approve: "yes",
      budget: "0.01",
      inputRate: "20000",
    });
    await assert.rejects(
      request(owner, "Continue", job.conversationId),
      /spending budget/,
    );
    await config("PAID", {
      verified: "yes",
      approve: "yes",
      budget: "1",
      userDaily: "1",
    });
    await assert.rejects(request(owner), /24-hour/);
    await config("PAID", { verified: "yes", approve: "yes", budget: "1" });
    const continued = await request(owner, "Continue", job.conversationId);
    assert.equal(continued.credential, job.credential);
    assert.ok(continued.turns.some((m) => m.content === "Fixture answer"));
    await db.aiUsage.update({
      where: { id: continued.id },
      data: { status: "INTERRUPTED" },
    });
    for (const [key, value, msg] of [
      ["rpm", "1", "minute"],
      ["rpd", "1", "24-hour"],
      ["tpm", "1", "minute"],
      ["tpd", "1", "24-hour"],
      ["input", "10", "input token"],
      ["chars", "2", "message limit"],
    ] as const) {
      await config("PAID", {
        verified: "yes",
        approve: "yes",
        budget: "1",
        [key]: value,
      });
      await assert.rejects(request(viewer), new RegExp(msg));
    }
    // Two eligible users compete for the final cent with two available generation slots.
    const paid = {
      verified: "yes",
      approve: "yes",
      budget: "0.01",
      inputRate: "2200",
      concurrency: "2",
      tpm: "20000",
    };
    await config("PAID", paid);
    const race = await Promise.allSettled([request(admin), request(viewer)]);
    assert.equal(race.filter((x) => x.status === "fulfilled").length, 1);
    assert.match(
      String(race.find((x) => x.status === "rejected")?.reason),
      /spending budget/,
    );
    await config("FREE", { intent: "activate", verified: "yes" });
    await config("PAID", { ...paid, intent: "activate", reuse: "yes" });
    await assert.rejects(request(admin), /spending budget/);
    const records = await db.aiUsage.count();
    const documents = await db.aiSection.count();
    await config("FREE", { intent: "activate", verified: "yes" });
    assert.equal(await db.aiUsage.count(), records);
    assert.equal(await db.aiSection.count(), documents);
    await db.user.update({ where: { id: viewer }, data: { aiBlocked: true } });
    await assert.rejects(request(viewer), /unavailable/);
    await config("FREE", { intent: "disable" });
    await assert.rejects(request(), /unavailable/);
    assert.ok(await db.aiMessage.findUnique({ where: { id: job.id } }));
    const hits = await db.$transaction((tx) =>
      retrieve(tx, "What proof supports incident recovery?", 3),
    );
    assert.ok(hits.some((x) => /incident|recovery/i.test(x.body)));
  } finally {
    await db.aiUsage.deleteMany({ where: { id: { in: ids } } });
    await db.auditLog.deleteMany({ where: { userId: { in: users } } });
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.aiSettings.update({
      where: { id: 1 },
      data: {
        ...original,
        audience: original.audience as Prisma.InputJsonValue,
        profiles: original.profiles as Prisma.InputJsonValue,
      },
    });
    await db.$disconnect();
  }
});
