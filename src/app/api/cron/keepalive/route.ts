import { db } from "@/lib/db";
import { safeEqual } from "@/lib/crypto";

// Daily keep-alive called by Vercel Cron (vercel.json). Supabase's free plan
// pauses a project after a week without activity; one small query a day keeps
// the database awake. Vercel sends "Authorization: Bearer <CRON_SECRET>".
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) return new Response("Unauthorised", { status: 401 });
  const nrens = await db.nren.count();
  return Response.json({ ok: true, nrens, at: new Date().toISOString() });
}
