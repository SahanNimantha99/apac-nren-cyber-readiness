import { db } from "./db";

export async function audit(userId: string | null, action: string, target?: string, detail?: unknown) {
  await db.auditLog.create({
    data: {
      userId,
      action,
      target,
      detail: detail === undefined ? null : typeof detail === "string" ? detail : JSON.stringify(detail),
    },
  });
}
