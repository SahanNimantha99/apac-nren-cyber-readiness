import { csvResponse } from "@/lib/csv";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";

export async function GET() {
  const user = await getCurrentUser();
  if (user?.role === "VIEWER") return new Response("Forbidden", {status:403});
  if (!user?.nrenId) return new Response("Unauthorised", { status: 401 });
  const subs = await db.submission.findMany({
    where: { nrenId: user.nrenId },
    include: { round: true, answers: { orderBy: { questionCode: "asc" } } },
    orderBy: { round: { year: "asc" } },
  });
  const scores = await db.scoreRecord.findMany({ where: { nrenId: user.nrenId }, include: { round: true } });
  const rows: (string | number | boolean | null)[][] = [["Year", "Status", "Question", "Level", "Verified", "Evidence note", "Evidence link", "Evidence file", "Year Readiness Index"]];
  for (const s of subs) {
    const idx = scores.find((x) => x.roundId === s.roundId)?.overall ?? null;
    for (const a of s.answers) {
      rows.push([s.round.year, s.status, a.questionCode, a.level, a.verified, a.evidenceNote, a.evidenceLink, a.evidenceName, idx]);
    }
  }
  return csvResponse(`${user.nren!.slug}-history.csv`, rows);
}
