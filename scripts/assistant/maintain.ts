import { db } from "../../src/lib/db";
async function maintain() {
  const s = await db.aiSettings.findUniqueOrThrow({ where: { id: 1 } });
  const cutoff = new Date(Date.now() - s.retentionDays * 86400000);
  await db.aiConversation.deleteMany({ where: { updatedAt: { lt: cutoff } } });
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
