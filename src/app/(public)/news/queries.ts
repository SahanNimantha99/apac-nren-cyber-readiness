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

export function publicPost(slug: string) {
  return db.newsPost.findFirst({
    where: { slug, published: true, OR: [{ candidate: null }, { candidate: { is: { status: "APPROVED" } } }] },
    include: { candidate: { select: { ...candidate.select, originalTitle: true, originalSummary: true } } },
  });
}
