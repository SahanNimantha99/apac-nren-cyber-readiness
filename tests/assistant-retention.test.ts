import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { db } from "../src/lib/db";
const database = new URL(process.env.DATABASE_URL || "postgresql://invalid");
assert.equal(database.hostname, "127.0.0.1");
assert.equal(database.pathname, "/nren_workbook_test");
test("maintenance expires transcripts and old usage independently", async () => {
  const user = await db.user.create({
    data: {
      name: "Retention fixture",
      email: randomUUID() + "@example.invalid",
      passwordHash: "fixture",
    },
  });
  const usageIds: string[] = [];
  try {
    const settings = await db.aiSettings.findUniqueOrThrow({
      where: { id: 1 },
    });
    const daysAgo = (n: number) => new Date(Date.now() - n * 86400000);
    const create = (age: number) =>
      db.aiConversation.create({
        data: {
          ownerId: user.id,
          title: "Fixture",
          updatedAt: daysAgo(age),
          messages: { create: { question: "synthetic", sources: [] } },
        },
      });
    const [old, recent] = await Promise.all([
      create(settings.retentionDays + 1),
      create(0),
    ]);
    for (const age of [181, 1]) {
      const id = randomUUID();
      usageIds.push(id);
      await db.aiUsage.create({
        data: {
          id,
          userId: user.id,
          mode: "PAID",
          model: "fixture",
          tokens: 100,
          costMicros: 10,
          status: "RUNNING",
          createdAt: daysAgo(age),
          expiresAt: daysAgo(age),
        },
      });
    }
    execFileSync(process.execPath, [
      "--import",
      "tsx",
      "scripts/assistant/maintain.ts",
    ]);
    assert.equal(await db.aiConversation.count({ where: { id: old.id } }), 0);
    assert.equal(
      await db.aiMessage.count({ where: { conversationId: old.id } }),
      0,
    );
    assert.equal(
      await db.aiMessage.count({ where: { conversationId: recent.id } }),
      1,
    );
    assert.equal(await db.aiUsage.count({ where: { id: usageIds[0] } }), 0);
    const retained = await db.aiUsage.findUniqueOrThrow({
      where: { id: usageIds[1] },
    });
    assert.equal(retained.status, "INTERRUPTED");
    assert.equal(retained.tokens, 100);
    assert.equal(retained.costMicros, BigInt(10));
  } finally {
    await db.aiUsage.deleteMany({ where: { id: { in: usageIds } } });
    await db.user.delete({ where: { id: user.id } });
    await db.$disconnect();
  }
});
