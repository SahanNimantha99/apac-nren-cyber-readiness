import type { Prisma } from "@prisma/client";
import { audience, audienceAdmission, type Guest } from "./audience";
import { db } from "../db";
import {
  AssistantError,
  cost,
  profiles,
  safeQuestion,
  type Mode,
} from "./policy";

import { bound, buildContext, retrievalQuestion, type Source } from "./context";
export type { Source, Turn } from "./context";
export async function lockedSettings(tx: Prisma.TransactionClient) {
  await tx.$queryRaw`SELECT id FROM "AiSettings" WHERE id=1 FOR UPDATE`;
  return tx.aiSettings.findUniqueOrThrow({ where: { id: 1 } });
}
export const unavailable = () =>
  new AssistantError("The assistant is currently unavailable.", 503);
export async function retrieve(
  tx: Prisma.TransactionClient,
  text: string,
  limit: number,
) {
  const expansions: Record<string, string> = {
    mfa: "authentication",
    outage: "recovery",
    breach: "incident",
    routing: "RPKI",
    mandate: "governance",
    proof: "evidence",
    restore: "recovery",
    phishing: "email",
  };
  const words = text.toLowerCase().match(/[a-z0-9]{2,}/g) || [];
  const terms = [
    ...new Set(
      words
        .filter(
          (w) =>
            ![
              "what",
              "which",
              "how",
              "our",
              "should",
              "does",
              "the",
              "can",
              "for",
              "with",
              "and",
              "from",
              "that",
              "are",
              "have",
              "would",
              "could",
              "this",
              "you",
              "me",
              "it",
              "more",
              "thoroughly",
              "explain",
              "please",
              "elaborate",
              "expand",
              "clarify",
              "further",
              "again",
              "detail",
              "details",
              "tell",
              "continue",
              "give",
              "show",
              "example",
              "examples",
            ].includes(w),
        )
        .flatMap((w) => [
          w,
          ...(Object.hasOwn(expansions, w) ? [expansions[w]] : []),
        ]),
    ),
  ].slice(0, 30);
  const question = text.match(/\b[1-7]\.[1-9]\b/)?.[0];
  if (!terms.length && !question) return [];
  return tx.$queryRaw<(Source & { body: string })[]>`
 SELECT d.title,d.url,s.label,s.body FROM "AiSection" s JOIN "AiDocument" d ON d.id=s."documentId",
 to_tsquery('english',${terms.join(" | ")}) q
 WHERE to_tsvector('english',s.label || ' ' || s.body) @@ q OR (${question || ""}<>'' AND s.label LIKE ${"%· Q" + question + " ·%"})
 ORDER BY (s.label LIKE ${"%· Q" + question + " ·%"}) DESC, ts_rank_cd(to_tsvector('english',s.label || ' ' || s.body),q) DESC,s.id LIMIT ${limit}`;
}
export async function reserve(
  userId: string | null,
  id: string,
  question: string,
  conversationId?: string,
  guest?: Guest,
  continuation?: string,
) {
  safeQuestion(question);
  return db.$transaction(
    async (tx) => {
      const s = await lockedSettings(tx),
        mode = s.mode as Mode,
        p = profiles(s.profiles)[mode];
      const credential = mode === "FREE" ? s.freeKey : s.paidKey;
      if (
        !s.enabled ||
        !credential ||
        !p ||
        (mode === "PAID" &&
          !(s.approvedBy && s.approvedAt && s.budgetCents > 0))
      )
        throw unavailable();
      const controls = audience(s.audience);
      if (
        !userId &&
        (!guest || !s.publicEnabled || controls.pauseUntil > Date.now())
      )
        throw new AssistantError(
          "Public access is currently unavailable. Sign in to use the portal assistant.",
          401,
        );
      const owner = userId
        ? { ownerId: userId }
        : { ownerId: null, guestId: guest!.guestId };
      const user =
        userId &&
        (await tx.user.findFirst({
          where: { id: userId, status: "ACTIVE", aiBlocked: false },
          select: { id: true },
        }));
      if (userId && !user) throw unavailable();
      if (
        await tx.aiAccessHold.findFirst({
          where: {
            subject: userId || guest!.guestId,
            expiresAt: { gt: new Date() },
          },
        })
      )
        throw new AssistantError(
          "Assistant access is temporarily restricted.",
          403,
        );
      if (question.length > p.chars)
        throw new AssistantError(
          "Shorten your question to the configured message limit.",
        );
      const now = new Date(),
        minute = new Date(+now - 60000),
        day = new Date(+now - 86400000);
      if (s.retryAfter && s.retryAfter > now)
        throw new AssistantError(
          "Groq is rate limited. Try after " + s.retryAfter.toISOString(),
          429,
        );
      if (await tx.aiUsage.findUnique({ where: { id } }))
        throw new AssistantError(
          "This request has already been received. Refresh the conversation.",
          409,
        );
      const recent = conversationId
        ? await tx.aiConversation.findFirst({
            where: {
              id: conversationId,
              ...owner,
              updatedAt: {
                gte: new Date(
                  +now -
                    (guest ? controls.guestDays : s.retentionDays) * 86400000,
                ),
              },
            },
            include: {
              messages: { orderBy: { createdAt: "desc" }, take: p.history },
            },
          })
        : null;
      if (conversationId && !recent)
        throw new AssistantError("Conversation unavailable.", 404);
      if (
        recent?.messages.some(
          (m) => m.status === "PENDING" && +m.createdAt > +now - 120000,
        )
      )
        throw new AssistantError("An answer is already in progress.", 409);
      const history = recent?.messages || [];
      if (
        continuation &&
        (!recent ||
          recent.messages[0]?.id !== continuation ||
          history[0].status !== "LIMIT")
      )
        throw new AssistantError(
          "Only the latest shortened answer can be continued.",
          409,
        );
      if (continuation) question = "Continue";

      const docs = await retrieve(
        tx,
        retrievalQuestion(question, history),
        p.sections,
      );
      const { turns, sources } = buildContext(
        continuation
          ? "Continue the preceding answer from its ending without repeating it."
          : question,
        history,
        docs,
        p.input,
      );
      if (bound(turns) > p.input)
        throw new AssistantError(
          "This question exceeds the input token allowance. Shorten it and try again.",
        );
      const tokens = bound(turns) + p.output,
        charge = cost(p, p.input, p.output);
      const sum = (since: Date) =>
        tx.aiUsage.aggregate({
          where: { createdAt: { gte: since } },
          _count: true,
          _sum: { tokens: true },
        });
      const [m, d, u, active] = await Promise.all([
        sum(minute),
        sum(day),
        tx.aiUsage.count({ where: { userId, createdAt: { gte: day } } }),
        tx.aiUsage.count({
          where: { status: "RUNNING", expiresAt: { gt: now } },
        }),
      ]);
      if (active >= p.concurrency)
        throw new AssistantError(
          "All generation slots are busy. Try again after an answer finishes.",
          429,
        );
      if (
        (userId && controls.period === 24 && u >= p.userDaily) ||
        d._count >= p.rpd ||
        (d._sum.tokens || 0) + tokens > p.tpd
      )
        throw new AssistantError(
          "The rolling 24-hour allowance is exhausted. Try again as earlier requests expire.",
          429,
        );
      if (m._count >= p.rpm || (m._sum.tokens || 0) + tokens > p.tpm)
        throw new AssistantError(
          "The rolling minute allowance is exhausted. Try again in a minute.",
          429,
        );
      if (mode === "PAID") {
        const first = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
        const spent = await tx.aiUsage.aggregate({
          where: { mode: "PAID", createdAt: { gte: new Date(first - 120000) } },
          _sum: { costMicros: true },
        });
        if (guest) {
          const publicSpend = await tx.aiUsage.aggregate({
            where: {
              anonymous: true,
              mode: "PAID",
              createdAt: { gte: new Date(first - 120000) },
            },
            _sum: { costMicros: true },
          });
          if (
            (publicSpend._sum.costMicros ?? BigInt(0)) + charge >
            BigInt(s.budgetCents) *
              BigInt(100) *
              BigInt(100 - controls.reserved)
          )
            throw new AssistantError(
              "The public monthly budget has been reached.",
              429,
            );
        }
        if (
          (spent._sum.costMicros ?? BigInt(0)) + charge >
          BigInt(s.budgetCents) * BigInt(10000)
        )
          throw new AssistantError(
            "The approved monthly spending budget has been reached.",
            429,
          );
      }
      await audienceAdmission(tx, userId, guest, controls, p, tokens, now);
      const convo = recent
        ? await tx.aiConversation.update({
            where: { id: recent.id },
            data: { updatedAt: now },
          })
        : await tx.aiConversation.create({
            data: { ...owner, title: question.slice(0, 72) },
          });
      await tx.aiMessage.create({
        data: { id, conversationId: convo.id, question, sources },
      });
      await tx.aiUsage.create({
        data: {
          id,
          userId,
          anonymous: !!guest,
          guestId: guest?.guestId,
          networkKey: guest?.networkKey,
          mode,
          model: p.model,
          status: "RUNNING",
          tokens,
          costMicros: charge,
          expiresAt: new Date(+now + 120000),
        },
      });
      return { id, conversationId: convo.id, turns, sources, p, credential };
    },
    { maxWait: 5000, timeout: 10000 },
  );
}
