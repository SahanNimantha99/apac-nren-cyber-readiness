import { db } from "@/lib/db";
import { badgeSvg } from "@/lib/badge";
import { findPublicNren, publicIdentity } from "@/lib/public-data";

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string; year: string }> }) {
  const { slug, year } = await params;
  const y = Number(year.replace(/\.svg$/, ""));
  const nren = await findPublicNren(slug);
  const rec = nren
    ? await db.scoreRecord.findFirst({ where: { nrenId: nren.id, published: true, round: { year: y } } })
    : null;
  if (!nren || !rec) return new Response("Not found", { status: 404 });
  return new Response(badgeSvg(publicIdentity(nren).displayName, y, rec.overall), {
    headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=3600" },
  });
}
