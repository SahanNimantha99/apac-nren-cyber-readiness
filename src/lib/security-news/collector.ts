import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "../db";
import { enqueue } from "./delivery";
import {
  fetchFeed,
  images,
  isCategory,
  parseFeed,
  rank,
  classify,
  storyRelation,
} from "./feed";

const day = 86_400_000;
const lock = (tx: Prisma.TransactionClient) =>
  tx.$executeRaw`SELECT pg_advisory_xact_lock(7183402)`;
const lease = 15 * 60000;

// Skip local overlaps before they compete for a Prisma pool connection.
let collecting = false;

export async function collect(now = new Date(), load = fetchFeed) {
  if (collecting) return;
  collecting = true;
  try {
    return await collectOnce(now, load);
  } finally {
    collecting = false;
  }
}

async function collectOnce(now: Date, load: typeof fetchFeed) {
  const claim = await db.$transaction(async (tx) => {
    const [claimLock] = await tx.$queryRaw<{ acquired: boolean }[]>
      `SELECT pg_try_advisory_xact_lock(7183402) AS acquired`;
    if (!claimLock.acquired) return;
    const expired = await tx.newsCandidate.updateMany({
      where: {
        status: "PENDING",
        OR:[{pendingSince:{lte:new Date(+now-30*day)}},{pendingSince:null,collectedAt:{lte:new Date(+now-30*day)}}],
      },
      data: { status: "EXPIRED", revised: { increment: 1 } },
    });
    if (expired.count)
      await tx.auditLog.create({
        data: { action: "news.expired", detail: String(expired.count) },
      });
    const settings = await tx.newsSettings.findUniqueOrThrow({
      where: { id: 1 },
    });
    const active = await tx.newsRun.findFirst({
      where: { status: "RUNNING" },
      orderBy: { startedAt: "desc" },
    });
    if (active && +active.startedAt + lease > +now) return;
    if (active) {
      await tx.newsRun.update({
        where: { id: active.id },
        data: {
          status: "FAILED",
          finishedAt: now,
          errors: ["Collection worker interrupted"],
        },
      });
      const previous = await tx.newsRun.findFirst({
        where: { id: { not: active.id } },
        orderBy: { startedAt: "desc" },
      });
      if (previous?.status !== "FAILED")
        await enqueue(
          tx,
          "failure:" + active.id,
          "News collection interrupted",
          "The collection worker stopped before recording results.",
        );
    }
    const daily = settings.enabled && settings.nextRun <= now;
    if (!daily && !settings.requestedAt) return;
    const latest = await tx.newsRun.findFirst({
      orderBy: { startedAt: "desc" },
    });
    if (!daily && latest && +latest.startedAt + 5 * 60000 > +now) return;
    const run = await tx.newsRun.create({
      data: { startedAt: now, trigger: daily ? "scheduled" : "manual" },
    });
    await tx.newsSettings.update({
      where: { id: 1 },
      data: {
        requestedAt: null,
        ...(daily
          ? { nextRun: new Date(+now + settings.intervalHours * 3600000) }
          : {}),
      },
    });
    return { settings, run, daily };
  });
  if (!claim) return;
  const sources = await db.newsSource.findMany({
    where: { enabled: true, removed: false },
    orderBy: { id: "asc" },
    take: 32,
  });
  const results: {
    source: (typeof sources)[number];
    articles: Awaited<ReturnType<typeof parseFeed>>;
    error: string | null;
  }[] = [];
  for (const source of sources) {
    let stage = "Could not retrieve a safe HTTPS feed";
    try {
      const xml = await load(source.url);
      stage = "Invalid or unsupported feed XML";
      const articles = await parseFeed(
        xml,
        now,
        claim.settings.freshnessDays,
        source.url,
      );
      results.push({ source, articles, error: null });
    } catch {
      results.push({ source, articles: [], error: stage });
    }
    if (load === fetchFeed)
      await new Promise((resolve) => setTimeout(resolve, 200));
  }
  return db.$transaction(
    async (tx) => {
      await lock(tx);
      if (
        (await tx.newsRun.findUniqueOrThrow({ where: { id: claim.run.id } }))
          .status !== "RUNNING"
      )
        return;
      const settings = await tx.newsSettings.findUniqueOrThrow({
        where: { id: 1 },
      });
      const midnight = new Date(now);
      midnight.setUTCHours(0, 0, 0, 0);
      const dailyWhere = {
        collectedAt: { gte: midnight, lt: new Date(+midnight + day) },
      };
      const used =
        (await tx.newsCandidate.count({ where: dailyWhere })) +
        (await tx.newsTombstone.count({ where: dailyWhere }));
      const live = await tx.newsSource.findMany({
        where: { enabled: true, removed: false },
      });
      const current = results.filter((r) =>
        live.some((s) => s.id === r.source.id && s.url === r.source.url),
      );
      const errors: string[] = [],
        alerts: string[] = [];
      for (const { source, error } of current) {
        if (error) {
          const message = source.name + ": " + error;
          errors.push(message);
          if (!source.failureSince) alerts.push(message);
          await tx.newsSource.update({
            where: { id: source.id },
            data: {
              failureSince: source.failureSince ?? now,
              lastError: message,
            },
          });
        } else if (source.failureSince) {
          await tx.newsSource.update({
            where: { id: source.id },
            data: { failureSince: null, lastError: null },
          });
        }
      }
      if (!current.length) {
        errors.push("No enabled sources available");
        const previous = await tx.newsRun.findFirst({
          where: { id: { not: claim.run.id } },
          orderBy: { startedAt: "desc" },
        });
        if (!JSON.stringify(previous?.errors ?? []).includes(errors[0]))
          alerts.push(errors[0]);
      }
      const pool = current
        .flatMap(({ source, articles }) =>
          articles.map((article) => ({
            source,
            article,
            score: rank(
              article.title,
              article.summary,
              source.category,
              source.priority,
            ),
          })),
        )
        .sort(
          (a, b) =>
            b.score - a.score ||
            +b.article.publishedAt - +a.article.publishedAt,
        );
      const recent = await tx.newsCandidate.findMany({
        select: { id: true, title: true, summary: true, publishedAt: true },
        orderBy: { collectedAt: "desc" },
        take: 500,
      });
      const exact = {
        where: {
          OR: [
            {
              guidKey: {
                in: pool.flatMap((p) =>
                  p.article.guidKey ? [p.article.guidKey] : [],
                ),
              },
            },
            { urlKey: { in: pool.map((p) => p.article.urlKey) } },
            { titleKey: { in: pool.flatMap(p=>[p.article.titleKey,p.source.id+":"+p.article.titleKey]) } },
          ],
        },
        select: { sourceId:true,urlKey: true, titleKey: true, guidKey: true },
      };
      const known = [
        ...(await tx.newsCandidate.findMany(exact)),
        ...(await tx.newsTombstone.findMany(exact)),
      ];
      const guids = new Set(known.map((x) => x.guidKey));
      const urls = new Set(known.map((r) => r.urlKey)),
        titles = new Set(known.map(r=>r.titleKey.includes(":")?r.titleKey:r.sourceId+":"+r.titleKey));
      let added = 0;
      for (const { source, article } of pool) {
        const titleKey=source.id+":"+article.titleKey;
        if (used + added >= settings.dailyLimit) break;
        if (
          !isCategory(source.category) ||
          (article.guidKey && guids.has(article.guidKey)) ||
          urls.has(article.urlKey) ||
          titles.has(titleKey) ||
          +article.publishedAt < +now - settings.freshnessDays * day
        )
          continue;
        const id = randomUUID();
        const { category, tags } = classify(
          article.title,
          article.summary,
          source.category,
          source.name,
        );
        const matches = recent.map((r) => ({
          id: r.id,
          kind: storyRelation(r, article),
        }));
        const similarIds = matches
          .filter((r) => r.kind === "potential")
          .slice(0, 5)
          .map((r) => r.id);
        const relatedIds = matches
          .filter((r) => r.kind === "related")
          .slice(0, 5)
          .map((r) => r.id);
        await tx.newsCandidate.create({
          data: {
            ...article,titleKey,
            id,
            sourceId: source.id,
            publisher: source.name,
            runId: claim.run.id,
            collectedAt: now,
            category,
            tags,
            image: images[category],
            similarIds,
            relatedIds,
          },
        });
        if (similarIds.length)
          await tx.newsCandidate.updateMany({
            where: { id: { in: similarIds } },
            data: { similarIds: { push: id } },
          });
        if (relatedIds.length)
          await tx.newsCandidate.updateMany({
            where: { id: { in: relatedIds } },
            data: { relatedIds: { push: id } },
          });
        if (article.guidKey) guids.add(article.guidKey);
        urls.add(article.urlKey);
        titles.add(titleKey);
        recent.unshift({
          id,
          title: article.title,
          summary: article.summary,
          publishedAt: article.publishedAt,
        });
        added++;
      }
      const status = !errors.length
        ? "SUCCESS"
        : current.some((r) => !r.error)
          ? "PARTIAL"
          : "FAILED";
      await tx.newsRun.update({
        where: { id: claim.run.id },
        data: { status, added, errors, finishedAt: new Date() },
      });
      if (alerts.length)
        await enqueue(
          tx,
          "failure:" + claim.run.id,
          "Cybersecurity news collection alert",
          alerts.join("\n"),
        );
      if (claim.daily && status !== "FAILED") {
        const pending = await tx.newsCandidate.findMany({
          where: { status: "PENDING", digestedAt: null },
          orderBy: { collectedAt: "desc" },
        });
        if (pending.length) {
          await enqueue(
            tx,
            "digest:" + now.toISOString().slice(0, 10),
            "Cybersecurity news awaiting review",
            pending.map((p) => p.publisher + " — " + p.title).join("\n"),
          );
          await tx.newsCandidate.updateMany({
            where: { id: { in: pending.map((p) => p.id) } },
            data: { digestedAt: now },
          });
        }
      }
      return { status, added };
    },
    { timeout: 60000 },
  );
}
