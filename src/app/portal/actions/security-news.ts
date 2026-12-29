"use server";
import { queueHref } from "@/lib/security-news/queue-order";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/session";
import { db } from "@/lib/db";
import { activeAdmin, moderate, ReviewError } from "@/lib/security-news/review";
import { feedURL, isCategory } from "@/lib/security-news/feed";

const path = "/portal/admin/news";
function invalidateNews() {
  revalidatePath(path);
  revalidatePath("/portal/admin");
  revalidatePath("/news", "layout");
  revalidatePath("/");
}
function finish(message: string, context?: unknown): never {
  invalidateNews();
  redirect(queueHref(context,message));
}
async function applyReview(form: FormData): Promise<string> {
  const user = await requireUser(["ADMIN"]);
  let message;
  try {
    message = await moderate(user.id, form);
  } catch (error) {
    message =
      error instanceof ReviewError
        ? error.message
        : "Unable to save review. Refresh and try again.";
  }
  return message;
}
export async function reviewAction(form: FormData) {
  finish(await applyReview(form),form.get("queue"));
}
// Dialog submissions use an explicit result instead of an App Router redirect.
export async function reviewDialogAction(form: FormData): Promise<string> {
  const message = await applyReview(form);
  invalidateNews();
  return message;
}
export async function configAction(form: FormData) {
  const user = await requireUser(["ADMIN"]);
  const get = (k: string) => String(form.get(k) ?? "").trim();
  const integer = (key: string, min: number, max: number) => {
    const n = Number(get(key));
    if (!get(key) || !Number.isInteger(n) || n < min || n > max)
      throw new ReviewError("Invalid " + key + ".");
    return n;
  };
  let message;
  try {
    message = await db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(7183402)`;
      await activeAdmin(tx, user.id);
      const op = get("op"),
        id = get("id");
      let detail = "",
        target = id || "collection";
      if (op === "fetch") {
        const [settings, running] = await Promise.all([
          tx.newsSettings.findUniqueOrThrow({ where: { id: 1 } }),
          tx.newsRun.count({ where: { status: "RUNNING" } }),
        ]);
        if (running) return "Collection already in progress.";
        if (settings.requestedAt)
          return "Request already queued for the next scheduler check.";
        await tx.newsSettings.update({
          where: { id: 1 },
          data: { requestedAt: new Date() },
        });
      } else if (op === "settings") {
        const data = {
          enabled: get("enabled") === "on",
          dailyLimit: integer("dailyLimit", 1, 100),
          freshnessDays: integer("freshnessDays", 1, 30),
        };
        await tx.newsSettings.update({ where: { id: 1 }, data });
        detail = JSON.stringify(data);
      } else if (op === "remove") {
        await tx.newsSource.update({
          where: { id },
          data: {
            enabled: false,
            removed: true,
            failureSince: null,
            lastError: null,
          },
        });
      } else if (op === "source") {
        let url;
        try {
          url = feedURL(get("url")).href;
        } catch {
          throw new ReviewError("Enter a public HTTPS feed URL.");
        }
        const category = get("category"),
          name = get("name"),
          enabled = get("enabled") === "on";
        if (!isCategory(category) || !name || name.length > 140)
          throw new ReviewError("Check source name and category.");
        if (
          enabled &&
          (await tx.newsSource.count({
            where: { enabled: true, removed: false, id: { not: id } },
          })) >= 32
        )
          throw new ReviewError("Up to 32 feeds can be enabled.");
        const data = {
          name,
          url,
          category,
          priority: integer("priority", 0, 10),
          enabled,
          removed: false,
          lastError: null,
          failureSince: null,
        };
        const saved = id
          ? await tx.newsSource.update({ where: { id }, data })
          : await tx.newsSource.upsert({
              where: { url, removed: true },
              update: data,
              create: data,
            });
        target = saved.id;
        detail = JSON.stringify({
          name,
          category,
          enabled,
          priority: data.priority,
          url,
        });
      } else throw new ReviewError("Unknown configuration action.");
      await tx.auditLog.create({
        data: { userId: user.id, action: "news.config." + op, target, detail },
      });
      return op === "fetch"
        ? "Collection requested. The scheduler checks every five minutes."
        : "Configuration saved.";
    });
  } catch (error) {
    message =
      error instanceof ReviewError
        ? error.message
        : "Configuration could not be saved. Check for a duplicate feed URL and retry.";
  }
  finish(message);
}
