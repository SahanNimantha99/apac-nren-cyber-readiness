import { db } from "../../src/lib/db";
import { audience } from "../../src/lib/assistant/audience";
async function maintain() {
  const s = await db.aiSettings.findUniqueOrThrow({ where: { id: 1 } });
  await db.aiAccessHold.deleteMany({
    where: { expiresAt: { lte: new Date() } },
  });
  const cutoff = new Date(Date.now() - s.retentionDays * 86400000);
  await db.aiConversation.deleteMany({
    where: {
      OR: [
        { ownerId: { not: null }, updatedAt: { lt: cutoff } },
        {
          ownerId: null,
          updatedAt: {
            lt: new Date(
              Date.now() - 86400000 * audience(s.audience).guestDays,
            ),
          },
        },
      ],
    },
  });
  await db.aiUsage.updateMany({
    where: {
      anonymous: true,
      createdAt: {
        lt: new Date(
          Date.now() - 86400000 * Math.max(audience(s.audience).guestDays, 7),
        ),
      },
    },
    data: { guestId: null, networkKey: null },
  });
  await db.aiLimitDay.deleteMany({
    where: { day: { lt: new Date(Date.now() - 180 * 86400000) } },
  });
  await db.aiUsage.deleteMany({
    where: { createdAt: { lt: new Date(Date.now() - 180 * 86400000) } },
  });
  await db.aiUsage.updateMany({
    where: { status: "RUNNING", expiresAt: { lt: new Date() } },
    data: { status: "INTERRUPTED" },
  });
  await db.$executeRaw`UPDATE "AiMessage" SET status='INTERRUPTED' WHERE status='PENDING' AND "createdAt"<CURRENT_TIMESTAMP-INTERVAL '5 minutes'`;
}
maintain()
  .catch(() => {
    console.error("AI maintenance failed");
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
