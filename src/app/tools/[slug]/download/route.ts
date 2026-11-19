import { downloadUrl } from "@/lib/download-url";
import { db } from "@/lib/db";

// Counts the download (impact reporting for the funder) and redirects to the file or repository.
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tool = await db.tool.findUnique({ where: { slug } });
  if (!tool || !tool.published || !tool.url) return new Response("Not found", { status: 404 });
  let destination: URL;
  try { destination = downloadUrl(tool.url); } catch { return new Response("Download link unavailable. Please contact the project team.", { status: 503 }); }
  await db.tool.update({ where: { id: tool.id }, data: { downloads: { increment: 1 } } });
  return Response.redirect(destination, 302);
}
