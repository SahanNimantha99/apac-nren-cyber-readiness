import { db } from "@/lib/db";

// Counts the download (impact reporting for the funder) and redirects to the file or repository.
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tool = await db.tool.findUnique({ where: { slug } });
  if (!tool || !tool.published || !tool.url) return new Response("Not found", { status: 404 });
  await db.tool.update({ where: { id: tool.id }, data: { downloads: { increment: 1 } } });
  return Response.redirect(new URL(tool.url, req.url), 302);
}
