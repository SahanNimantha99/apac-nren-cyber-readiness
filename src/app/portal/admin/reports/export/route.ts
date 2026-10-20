import { csvResponse } from "@/lib/csv";
import { db } from "@/lib/db";
import { DOMAINS } from "@/lib/framework-data";
import { getCurrentUser } from "@/lib/session";
import { audit } from "@/lib/audit";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (user?.role !== "ADMIN") return new Response("Forbidden", { status: 403 });
  const type = new URL(req.url).searchParams.get("type");
  await audit(user.id, "report.exported", type ?? "");

  if (type === "answers") {
    const answers = await db.answer.findMany({ include: { submission: { include: { nren: true, round: true } } }, orderBy: [{ submission: { round: { year: "asc" } } }, { questionCode: "asc" }] });
    return csvResponse("all-answers.csv", [
      ["Year", "NREN", "Country", "Status", "Question", "Level", "Verified", "Evidence note", "Evidence link", "Evidence file"],
      ...answers.map((a) => [a.submission.round.year, a.submission.nren.name, a.submission.nren.country, a.submission.status, a.questionCode, a.level, a.verified, a.evidenceNote, a.evidenceLink, a.evidenceName]),
    ]);
  }
  if (type === "downloads") {
    const tools = await db.tool.findMany({ orderBy: { title: "asc" } });
    return csvResponse("tool-downloads.csv", [["Tool", "Version", "Licence", "Downloads"], ...tools.map((t) => [t.title, t.version, t.licence, t.downloads])]);
  }
  const scores = await db.scoreRecord.findMany({ include: { nren: true, round: true }, orderBy: [{ round: { year: "asc" } }, { overall: "desc" }] });
  return csvResponse("all-scores.csv", [
    ["Year", "NREN", "Country", "Consent", "Public label", "Published", "Readiness Index", ...DOMAINS.map((d) => d.name), "Source"],
    ...scores.map((s) => {
      const d = JSON.parse(s.domainScores);
      return [s.round.year, s.nren.name, s.nren.country, s.nren.consent, s.nren.anonLabel, s.published, s.overall, ...DOMAINS.map((x) => d[x.key]), s.source];
    }),
  ]);
}
