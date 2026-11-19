import { db } from "@/lib/db";
import { evidenceKey } from "@/lib/portal";
import { getCurrentUser } from "@/lib/session";
import { getFile } from "@/lib/storage";

// Evidence is confidential: only the owning NREN's users and project admins may download it.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (user?.role === "VIEWER") return new Response("Forbidden", { status: 403 });
  if (!user) return new Response("Unauthorised", { status: 401 });
  const answer = await db.answer.findUnique({ where: { id: (await params).id }, include: { submission: true } });
  if (!answer?.evidenceFile) return new Response("Not found", { status: 404 });
  if (user.role !== "ADMIN" && user.nrenId !== answer.submission.nrenId) return new Response("Forbidden", { status: 403 });

  const data = await getFile(evidenceKey(answer.submission.nrenId, answer.evidenceFile));
  if (!data) return new Response("Not found", { status: 404 });
  const name = (answer.evidenceName ?? answer.evidenceFile).replace(/["\r\n]/g, "");
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
