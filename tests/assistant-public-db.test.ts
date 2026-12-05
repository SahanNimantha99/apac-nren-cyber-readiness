import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { db } from "../src/lib/db";
import { reserve } from "../src/lib/assistant/admission";
import { defaults } from "../src/lib/assistant/policy";
import type { Prisma } from "@prisma/client";
const url = new URL(process.env.DATABASE_URL || "postgresql://invalid");
assert.equal(url.hostname, "127.0.0.1");
assert.equal(url.pathname, "/nren_workbook_test");
test("anonymous admission serializes reservations, applies runtime limits, holds and retention", async () => {
  const original = await db.aiSettings.findUniqueOrThrow({ where: { id: 1 } });
  const guest = { guestId: randomUUID(), networkKey: randomUUID() },
    other = { guestId: randomUUID(), networkKey: guest.networkKey };
  const ids: string[] = [];
  const ask = (actor = guest) => {
    const id = randomUUID();
    ids.push(id);
    return reserve(null, id, "What is DNSSEC?", undefined, actor);
  };
  const set = (data: Prisma.AiSettingsUpdateInput) =>
    db.aiSettings.update({ where: { id: 1 }, data });
  const profile = { ...defaults, concurrency: 4, tpm: 40000, rpm: 100 };
  try {
    await set({
      enabled: true,
      freeKey: "test",
      publicEnabled: false,
      profiles: { FREE: profile, PAID: profile },
      audience: { guestSlots: 2 },
    });
    await assert.rejects(ask(), /Public access/);
    await set({ publicEnabled: true, audience: { guestQuestions: 1 } });
    const both = await Promise.allSettled([ask(), ask()]);
    assert.equal(both.filter((x) => x.status === "fulfilled").length, 1);
    const admitted = both.find((x) => x.status === "fulfilled")!.value;
    await db.aiUsage.update({
      where: { id: admitted.id },
      data: { status: "COMPLETE", tokens: 110 },
    });
    await assert.rejects(ask(), /usage allowance/);
    await set({ audience: { guestTokens: 1 } });
    await assert.rejects(ask(), /usage allowance/);
    await set({ audience: { guestMinute: 1 } });
    await assert.rejects(ask(), /usage allowance/);
    await set({ audience: { networkQuestions: 1 } });
    await assert.rejects(ask(other), /network/);
    await set({ audience: { pauseUntil: Date.now() + 60000 } });
    await assert.rejects(ask(), /Public access/);
    await set({ audience: { guestDays: 1, reserved: 100 } });
    await assert.rejects(ask(other), /shared allowance/);
    await db.aiAccessHold.create({
      data: { subject: guest.guestId, expiresAt: new Date(Date.now() + 60000) },
    });
    await assert.rejects(ask(), /temporarily restricted/);
    await set({
      mode: "PAID",
      paidKey: "test",
      budgetCents: 1,
      approvedBy: "fixture",
      approvedAt: new Date(),
      profiles: { FREE: profile, PAID: { ...profile, inputRate: 2200 } },
      audience: { reserved: 75, guestDays: 1 },
    });
    await assert.rejects(ask(other), /public monthly budget/);
    const old = new Date(Date.now() - 8 * 86400000);
    await db.aiConversation.update({
      where: { id: admitted.conversationId },
      data: { updatedAt: old },
    });
    await db.aiUsage.update({
      where: { id: admitted.id },
      data: { createdAt: old },
    });
    execFileSync(process.execPath, [
      "--import",
      "tsx",
      "scripts/assistant/maintain.ts",
    ]);
    assert.equal(
      await db.aiConversation.count({ where: { id: admitted.conversationId } }),
      0,
    );
    const retained = await db.aiUsage.findUniqueOrThrow({
      where: { id: admitted.id },
    });
    assert.ok(retained.anonymous && !retained.guestId && !retained.networkKey);
  } finally {
    await db.aiUsage.deleteMany({ where: { id: { in: ids } } });
    await db.aiAccessHold.deleteMany({ where: { subject: guest.guestId } });
    await db.aiConversation.deleteMany({
      where: { guestId: { in: [guest.guestId, other.guestId] } },
    });
    await set({
      ...original,
      profiles: original.profiles as Prisma.InputJsonValue,
      audience: original.audience as Prisma.InputJsonValue,
    });
    await db.$disconnect();
  }
});
