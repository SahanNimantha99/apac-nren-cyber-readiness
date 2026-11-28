import { getCurrentUser } from "@/lib/session";
import { db } from "@/lib/db";

export async function POST(req: Request) {
  const response = (text: string, status: number) =>
    new Response(text, {
      status,
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Type": "text/plain; charset=utf-8",
        "Referrer-Policy": "no-referrer",
      },
    });
  const admin = await getCurrentUser();
  if (
    admin?.role !== "ADMIN" ||
    req.headers.get("origin") !== new URL(process.env.SITE_URL!).origin
  )
    return response("Forbidden", 403);
  const id = new URL(req.url).searchParams.get("id");
  if (!id || id.length > 160) return response("Invalid event", 400);
  const now = new Date();
  const ip = await db.$transaction(async (tx) => {
    const event = await tx.toolAccess.findFirst({
      where: { id, expiresAt: { gt: now }, ipExpiresAt: { gt: now } },
      select: { ip: true },
    });
    if (!event?.ip) return null;
    await tx.auditLog.create({
      data: { userId: admin.id, action: "analytics.ip.reveal", target: id },
    });
    return event.ip;
  });
  return ip ? response(ip, 200) : response("Address unavailable", 404);
}
