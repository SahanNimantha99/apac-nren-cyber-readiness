"use server";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { encrypt } from "@/lib/crypto";
import { canonical } from "@/lib/download-analytics/network";
import { href, parameters } from "@/lib/download-analytics/query";

export async function searchIP(form: FormData) {
  const admin = await requireUser(["ADMIN"]);
  const ip = canonical(String(form.get("address") ?? ""));
  const q = parameters(
    Object.fromEntries(
      [...form].filter(([k, v]) => k !== "address" && typeof v === "string"),
    ) as Record<string, string>,
  );
  if (!ip)
    redirect(href(q, { notice: "Enter a valid IP address.", network: "" }));
  await db.auditLog.create({
    data: { userId: admin.id, action: "analytics.ip.search" },
  });
  const token = encrypt(
    JSON.stringify({
      purpose: "analytics.search",
      admin: admin.id,
      ip,
      until: Date.now() + 15 * 60000,
    }),
  );
  redirect(
    href(q, {
      view: q.user ? "users" : "activity",
      page: "",
      network: token,
      notice: "",
    }),
  );
}
export async function erase(form: FormData) {
  const admin = await requireUser(["ADMIN"]);
  const id = String(form.get("id") ?? "");
  const scope = form.get("scope");
  if (
    !id ||
    id.length > 160 ||
    form.get("confirm") !== "yes" ||
    !["event", "account"].includes(String(scope))
  )
    redirect(
      href({ view: "activity", notice: "Confirm the records to delete." }),
    );
  await db.$transaction(async (tx) => {
    const result = await tx.toolAccess.deleteMany({
      where: scope === "event" ? { id } : { accountKey: id },
    });
    await tx.auditLog.create({
      data: {
        userId: admin.id,
        action: "analytics.erase." + scope,
        detail: String(result.count),
      },
    });
  });
  redirect(
    href({ view: "activity", notice: "Personal analytics records deleted." }),
  );
}
