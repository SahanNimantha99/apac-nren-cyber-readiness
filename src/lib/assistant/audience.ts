import { z } from "zod";
import { AssistantError, type Profile } from "./policy";
import type { Prisma } from "@prisma/client";
export const audienceFields = {
  guestDays: ["Guest session lifetime (days)", 7, 30],
  period: ["Personal quota window (hours)", 24, 168],
  guestQuestions: ["Questions per guest per window", 3, 100000],
  guestMinute: ["Requests per guest per minute", 2, 10000],
  guestTokens: ["Tokens per guest per window", 12000, 1000000000],
  guestSlots: ["Concurrent guest generations", 1, 64],
  memberMinute: ["Requests per account per minute", 20, 100000],
  memberTokens: ["Tokens per account per window", 160000, 2000000000],
  memberSlots: ["Concurrent generations per account", 1, 64],
  networkQuestions: ["Guest questions per network per window", 12, 100000],
  reserved: ["Global quota reserved for accounts (%)", 25, 100],
  pauseHours: ["Pause anonymous access (hours from save)", 0, 168],
} as const;
export const fieldNames = Object.keys(
  audienceFields,
) as (keyof typeof audienceFields)[];
export function audience(input: unknown) {
  const data = z.record(z.string(), z.unknown()).parse(input);
  const result = {} as Record<keyof typeof audienceFields, number>;
  for (const k of fieldNames)
    result[k] = z
      .number()
      .int()
      .min(k === "reserved" || k === "pauseHours" ? 0 : 1)
      .max(audienceFields[k][2])
      .parse(data[k] ?? audienceFields[k][1]);
  return {
    ...result,
    pauseUntil: z
      .number()
      .finite()
      .parse(data.pauseUntil ?? 0),
  };
}
export type Guest = { guestId: string; networkKey: string };
export async function audienceAdmission(
  tx: Prisma.TransactionClient,
  userId: string | null,
  guest: Guest | undefined,
  policy: ReturnType<typeof audience>,
  p: Profile,
  tokens: number,
  now: Date,
) {
  const own = guest ? { guestId: guest.guestId } : { userId };
  const windowStart = new Date(+now - policy.period * 3600000);
  const sinceMinute = new Date(+now - 60000);
  const aggregate = (who: Prisma.AiUsageWhereInput, since: Date) =>
    tx.aiUsage.aggregate({
      where: { ...who, createdAt: { gte: since } },
      _count: true,
      _sum: { tokens: true },
    });
  const personal = await aggregate(own, windowStart);
  const short = await aggregate(own, sinceMinute);
  const active = await tx.aiUsage.count({
    where: { ...own, status: "RUNNING", expiresAt: { gt: now } },
  });
  const quota = () =>
    new AssistantError(
      "Your usage allowance has been reached. Try again when earlier requests leave the quota window.",
      429,
    );
  if (
    personal._count >= (guest ? policy.guestQuestions : p.userDaily) ||
    (personal._sum.tokens ?? 0) + tokens >
      (guest ? policy.guestTokens : policy.memberTokens) ||
    short._count >= (guest ? policy.guestMinute : policy.memberMinute) ||
    active >= (guest ? policy.guestSlots : policy.memberSlots)
  )
    throw quota();
  if (!guest) return;
  if (
    (await tx.aiUsage.count({
      where: { networkKey: guest.networkKey, createdAt: { gte: windowStart } },
    })) >= policy.networkQuestions
  )
    throw new AssistantError(
      "Guest usage from this network has reached its allowance. Try later or sign in.",
      429,
    );
  const fraction = (100 - policy.reserved) / 100;
  const pool = { anonymous: true };
  const gMinute = await aggregate(pool, sinceMinute),
    gDay = await aggregate(pool, new Date(+now - 86400000));
  const slots = await tx.aiUsage.count({
    where: { ...pool, status: "RUNNING", expiresAt: { gt: now } },
  });
  if (
    slots >=
      Math.min(
        policy.guestSlots,
        Math.max(1, Math.floor(p.concurrency * fraction)),
      ) ||
    gMinute._count + 1 > Math.floor(p.rpm * fraction) ||
    gDay._count + 1 > Math.floor(p.rpd * fraction) ||
    (gMinute._sum.tokens ?? 0) + tokens > p.tpm * fraction ||
    (gDay._sum.tokens ?? 0) + tokens > p.tpd * fraction
  )
    throw new AssistantError(
      "The public assistant has reached its shared allowance. Try later or sign in.",
      429,
    );
}
