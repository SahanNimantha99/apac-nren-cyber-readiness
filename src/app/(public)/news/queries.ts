import type { NewsItem } from "@/components/news";
import { db } from "@/lib/db";

const candidate = {
  select: { publisher: true, category: true, image: true, originalUrl: true, publishedAt: true },
};

export function projectUpdates(take?: number, excludeId?: string) {
  return db.newsPost.findMany({
    where: { published: true, candidate: null, id: excludeId ? { not: excludeId } : undefined },
    orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
    take,
  });
}

const publishedCyber = { published: true, candidate: { is: { status: "APPROVED" as const } } };

export function countCybersecurityNews() {
  return db.newsPost.count({ where: publishedCyber });
}

export function cybersecurityNews(take: number, excludeId?: string, skip = 0) {
  return db.newsPost.findMany({
    where: { ...publishedCyber, id: excludeId ? { not: excludeId } : undefined },
    include: { candidate },
    skip,
    orderBy: [{ candidate: { publishedAt: "desc" } }, { id: "desc" }],
    take,
  });
}

// Prisma stores these UTC timestamps in PostgreSQL timestamp-without-time-zone columns.
// Order by the calendar day first so approval times within a day do not outrank source dates.
export async function cybersecurityNewsBySiteDay(take: number, skip: number): Promise<NewsItem[]> {
  type Row = Omit<NewsItem, "candidate"> &
    Omit<NonNullable<NewsItem["candidate"]>, "publishedAt"> & { sourcePublishedAt: Date };
  const rows = await db.$queryRaw<Row[]>`
    SELECT p.id, p.slug, p.title, p.body, p.author, p."publishedAt",
           c.publisher, c.category, c.image, c."originalUrl", c."publishedAt" AS "sourcePublishedAt"
    FROM "NewsPost" p JOIN "NewsCandidate" c ON c."postId" = p.id
    WHERE p.published AND c.status = 'APPROVED'
    ORDER BY p."publishedAt"::date DESC, c."publishedAt" DESC, p.id DESC
    LIMIT ${take} OFFSET ${skip}
  `;
  return rows.map(({ publisher, category, image, originalUrl, sourcePublishedAt, ...post }) => ({
    ...post, candidate: { publisher, category, image, originalUrl, publishedAt: sourcePublishedAt },
  }));
}

export function publicPost(slug: string) {
  return db.newsPost.findFirst({
    where: { slug, published: true, OR: [{ candidate: null }, { candidate: { is: { status: "APPROVED" } } }] },
    include: { candidate: { select: { ...candidate.select, originalTitle: true, originalSummary: true } } },
  });
}
