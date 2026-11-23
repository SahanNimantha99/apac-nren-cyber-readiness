import { createHmac, timingSafeEqual } from "node:crypto";
import { Prisma, type NewsCandidate } from "@prisma/client";
import { db } from "../db";
import {
  images,
  isCategory,
  classify,
  draftSummary,
  validSummary,
  storyRelation,
} from "./feed";

export class ReviewError extends Error {}
function check(value: unknown, message: string): asserts value {
  if (!value) throw new ReviewError(message);
}
type Selection = { id: string; revised: number };
function signature(payload: string) {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32)
    throw new Error("Session configuration required");
  return createHmac("sha256", secret)
    .update("news-preview-v1:" + payload)
    .digest("base64url");
}
export function repairDraft(row: NewsCandidate) {
  if (row.status !== "PENDING" || row.revised !== 0) return null;
  const summary = draftSummary(row.originalSummary);
  const { category, tags } = classify(
    row.title,
    summary,
    row.category,
    row.publisher,
  );
  if (
    summary === row.summary &&
    category === row.category &&
    tags.join() === row.tags.join()
  )
    return null;
  return { summary, category, image: images[category], tags };
}
export function previewTicket(
  userId: string,
  rows: Selection[],
  purpose = "approve",
) {
  check(rows.length > 0 && rows.length <= 20, "Select 1–20 pending articles.");
  const payload = Buffer.from(
    JSON.stringify({
      userId,
      purpose,
      expires: Date.now() + 15 * 60000,
      rows: rows.map(({ id, revised }) => ({ id, revised })),
    }),
  ).toString("base64url");
  return payload + "." + signature(payload);
}
function parseTicket(
  token: string,
  userId: string,
  purpose = "approve",
): Selection[] {
  const [payload, sig, extra] = token.split(".");
  check(
    !extra &&
      payload &&
      payload.length < 8000 &&
      sig &&
      /^[\w-]{43}$/.test(sig),
    "Preview the articles again.",
  );
  check(
    timingSafeEqual(Buffer.from(signature(payload)), Buffer.from(sig)),
    "Invalid preview.",
  );
  const data = JSON.parse(Buffer.from(payload, "base64url").toString()) as {
    userId: string;
    purpose: string;
    expires: number;
    rows: Selection[];
  };
  check(
    data.purpose === purpose &&
      data.userId === userId &&
      data.expires > Date.now(),
    "Preview expired. Review the selection again.",
  );
  return data.rows;
}
export async function activeAdmin(
  tx: Prisma.TransactionClient,
  userId: string,
) {
  check(
    await tx.user.count({
      where: { id: userId, role: "ADMIN", status: "ACTIVE" },
    }),
    "Active Admin access is required.",
  );
}
export async function moderate(userId: string, form: FormData) {
  const get = (key: string) => String(form.get(key) ?? "").trim();
  return db.$transaction(async (tx) => {
    await activeAdmin(tx, userId);
    const op = get("op");
    const audit = (action: string, target: string) =>
      tx.auditLog.create({
        data: { userId, action: "news." + action, target },
      });
    if (op === "approve") {
      check(get("confirm") === "yes", "Confirm the preview before publishing.");
      const rows = parseTicket(get("ticket"), userId);
      for (const { id, revised } of rows) {
        const item = await tx.newsCandidate.findFirst({
          where: { id, revised, status: "PENDING" },
        });
        check(item, "An article changed. Preview the selection again.");
        check(
          validSummary(item.summary),
          "Provide a complete, usable summary of up to 650 characters.",
        );
        const claimed = await tx.newsCandidate.updateMany({
          where: {
            id,
            revised,
            status: "PENDING",
            OR:[{pendingSince:{gt:new Date(Date.now()-30*86400000)}},{pendingSince:null,collectedAt:{gt:new Date(Date.now()-30*86400000)}}],
          },
          data: { status: "APPROVED", revised: { increment: 1 } },
        });
        check(claimed.count, "Article changed or expired. Refresh the review.");
        const post = item.postId
          ? await tx.newsPost.update({
              where: { id: item.postId },
              data: { title: item.title, body: item.summary, published: true },
            })
          : await tx.newsPost.create({
              data: {
                slug: "security-" + id,
                title: item.title,
                body: item.summary,
                author: item.publisher,
                published: true,
              },
            });
        await tx.newsCandidate.update({
          where: { id },
          data: { postId: post.id },
        });
        await audit("approved", id);
        await audit("published", post.id);
      }
      return "Published " + rows.length + " article(s).";
    }
    if (op !== "edit") {
      check(
        ["delete", "reject", "unpublish", "restore", "repair"].includes(op),
        "Unknown review operation.",
      );
      check(get("confirm") === "yes", "Confirmation is required.");
      const ids = form.getAll("id").map(String),
        revisions = form.getAll("revised").map(String);
      const rows =
        op === "repair"
          ? parseTicket(get("ticket"), userId, "repair")
          : ids.map((id, i) => ({
              id,
              revised: /^\d+$/.test(revisions[i] ?? "")
                ? Number(revisions[i])
                : -1,
            }));
      check(
        rows.length > 0 &&
          rows.length <= 20 &&
          new Set(rows.map((r) => r.id)).size === rows.length,
        "Select 1–20 distinct stories.",
      );
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(7183402)`;
      for (const { id, revised } of rows.sort((a, b) =>
        a.id.localeCompare(b.id),
      )) {
        const row = await tx.newsCandidate.findFirst({
          where: { id, revised },
        });
        check(row, "A selected story changed. Refresh the queue.");
        const where = { id, revised };
        if (op === "delete") {
          await tx.newsTombstone.create({
            data: {
              sourceId:row.sourceId,urlKey: row.urlKey,
              titleKey: row.titleKey,
              guidKey: row.guidKey,
              collectedAt: row.collectedAt,
            },
          });
          await tx.newsCandidate.delete({ where });
          if (row.postId)
            await tx.newsPost.delete({ where: { id: row.postId } });
        } else if (op === "repair") {
          const data = repairDraft(row);
          check(data, "Preview the current repair suggestions again.");
          const others = await tx.newsCandidate.findMany({
            where: {
              id: { not: id },
              publishedAt: {
                gte: new Date(+row.publishedAt - 7 * 86400000),
                lte: new Date(+row.publishedAt + 7 * 86400000),
              },
            },
            select: { id: true, title: true, summary: true, publishedAt: true },
            orderBy: { publishedAt: "desc" },
            take: 500,
          });
          const matches = others.map((other) => ({
            id: other.id,
            kind: storyRelation({ ...row, summary: data.summary }, other),
          }));
          const similarIds = matches
            .filter((m) => m.kind === "potential")
            .slice(0, 5)
            .map((m) => m.id);
          const relatedIds = matches
            .filter((m) => m.kind === "related")
            .slice(0, 5)
            .map((m) => m.id);
          await tx.newsCandidate.update({
            where,
            data: {
              ...data,
              similarIds,
              relatedIds,
              revised: { increment: 1 },
            },
          });
        } else {
          const expected =
            op === "restore"
              ? "REJECTED"
              : op === "unpublish"
                ? "APPROVED"
                : "PENDING";
          check(
            row.status === expected,
            "Selection contains an ineligible story.",
          );
          if (op === "unpublish" && row.postId)
            await tx.newsPost.update({
              where: { id: row.postId },
              data: { published: false },
            });
          await tx.newsCandidate.update({
            where,
            data: {
              status: op === "reject" ? "REJECTED" : "PENDING",pendingSince:op==="reject"?row.pendingSince:new Date(),
              revised: { increment: 1 },
            },
          });
        }
        await audit(
          {
            delete: "deleted",
            reject: "rejected",
            unpublish: "unpublished",
            restore: "restored",
            repair: "repaired",
          }[op]!,
          id,
        );
      }
      return (
        rows.length +
        " article(s) " +
        {
          delete: "deleted",
          reject: "rejected",
          unpublish: "unpublished",
          restore: "restored",
          repair: "repaired",
        }[op] +
        "."
      );
    }
    const id = get("id"),
      revised = Number(get("revised"));
    check(
      id && get("revised") !== "" && Number.isSafeInteger(revised),
      "Invalid article revision.",
    );
    const data: Prisma.NewsCandidateUpdateManyMutationInput = {
      revised: { increment: 1 },
    };
    {
      const title = get("title"),
        summary = get("summary"),
        category = get("category"),
        image = get("image");
      check(
        title && title.length <= 350 && summary && summary.length <= 650,
        "Enter a headline and summary within the field limits.",
      );
      check(
        isCategory(category) && Object.values(images).includes(image),
        "Select a listed category and site image.",
      );
      Object.assign(data, { title, summary, category, image });
    }
    const result = await tx.newsCandidate.updateMany({
      where: { id, revised, status: "PENDING" },
      data,
    });
    check(result.count, "Article already changed. Refresh the list.");
    await audit("edited", id);
    return "Changes saved.";
  });
}
