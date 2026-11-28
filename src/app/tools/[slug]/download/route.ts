import { downloadUrl } from "@/lib/download-url";
import { db } from "@/lib/db";

import { countRequest } from "@/lib/download-analytics/record";
import { qualifying } from "@/lib/download-analytics/request";

export const dynamic = "force-dynamic";
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tool = await db.tool.findUnique({ where: { slug } });
  if (!tool || !tool.published || !tool.url) return new Response("Not found", { status: 404 });
  let destination: URL;
  try { destination = downloadUrl(tool.url); } catch { return new Response("Download link unavailable. Please contact the project team.", { status: 503 }); }
  if (qualifying(req)) await countRequest(tool, req);
  return new Response(null, {status:302, headers:{Location:destination.href,"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
}
export const HEAD = GET;
