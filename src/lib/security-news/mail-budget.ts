import { db } from "../db";

// Count attempts conservatively, including failed/ambiguous sends. Serialize
// reservations across the web and ops processes. UTC month/day boundaries.
export async function reserveMail(news: boolean, now = new Date()) {
  const day = now.toISOString().slice(0, 10);
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(7183401)`;
    const usage = await tx.mailUsage.aggregate({
      where: { day: { startsWith: day.slice(0, 7) } },
      _sum: { attempts: true },
    });
    const today = await tx.mailUsage.findUnique({ where: { day } });
    if (
      (today?.attempts ?? 0) >= (news ? 75 : 100) ||
      (usage._sum.attempts ?? 0) >= (news ? 2250 : 3000)
    )
      return false;
    await tx.mailUsage.upsert({
      where: { day },
      create: { day, attempts: 1 },
      update: { attempts: { increment: 1 } },
    });
    return true;
  });
}
