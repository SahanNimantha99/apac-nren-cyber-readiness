import { participationMessage } from "./survey-import-policy";
import { db } from "./db";
import { DOMAINS } from "./framework-data";

export type PublicScore = {
  publicSlug: string;
  displayName: string;
  fullName: string | null; // null when anonymised
  country: string | null; // null when anonymised
  named: boolean;
  year: number;
  overall: number;
  domains: Record<string, number>;
  recommendations: string[];
  nrenId: string;
};

type NrenLike = { slug: string; name: string; fullName: string; country: string; consent: string; anonLabel: string };

export function publicIdentity(n: NrenLike) {
  const named = n.consent === "NAMED";
  return {
    named,
    publicSlug: named ? n.slug : n.anonLabel.toLowerCase().replace(/\s+/g, "-"),
    displayName: named ? n.name : n.anonLabel,
    fullName: named ? n.fullName : null,
    country: named ? n.country : null,
  };
}

/** Published scores only. NRENs with consent HIDDEN never appear. */
export async function publishedScores(year?: number): Promise<PublicScore[]> {
  const rows = await db.scoreRecord.findMany({
    where: {
      published: true,
      round: year ? { year } : undefined,
      nren: { active: true, consent: { not: "HIDDEN" } },
    },
    include: { nren: true, round: true },
    orderBy: [{ round: { year: "asc" } }, { overall: "desc" }],
  });
  return rows.map((r) => ({
    ...publicIdentity(r.nren),
    year: r.round.year,
    overall: r.overall,
    domains: JSON.parse(r.domainScores),
    recommendations: JSON.parse(r.recommendations),
    nrenId: r.nrenId,
  }));
}

export async function publishedYears(): Promise<number[]> {
  const rounds = await db.round.findMany({
    where: { scores: { some: { published: true } } },
    orderBy: { year: "asc" },
    select: { year: true },
  });
  return rounds.map((r) => r.year);
}

export async function findPublicNren(publicSlug: string) {
  const nrens = await db.nren.findMany({ where: { active: true, consent: { not: "HIDDEN" } } });
  return nrens.find((n) => publicIdentity(n).publicSlug === publicSlug) ?? null;
}

export function regionalAverage(scores: PublicScore[]) {
  if (!scores.length) return null;
  const overall = scores.reduce((s, x) => s + x.overall, 0) / scores.length;
  const domains: Record<string, number> = {};
  for (const d of DOMAINS) {
    domains[d.key] = scores.reduce((s, x) => s + (x.domains[d.key] ?? 0), 0) / scores.length;
  }
  return { overall: Math.round(overall * 10) / 10, domains };
}

/** Include unscored NRENs without pretending that an unpublished result means no response. */
export async function publicParticipation(year: number) {
  const rows = await db.nren.findMany({
    where: { active: true, consent: { not: "HIDDEN" } },
    include: { submissions: { where: { round: { year } }, select: { status: true, submittedAt: true } } },
    orderBy: { name: "asc" },
  });
  return rows.map(n => ({ ...publicIdentity(n), nrenId: n.id, message: participationMessage(n.submissions[0]) })).sort((a, b) => a.displayName.localeCompare(b.displayName));
}

/** Count verified networks with neither a published score nor a submitted survey for the round. */
export function verifiedWithoutSurvey(year: number) {
  return db.nren.count({
    where: {
      active: true,
      consent: { not: "HIDDEN" },
      checks: { some: {} },
      scores: { none: { published: true, round: { year } } },
      submissions: { none: { round: { year }, OR: [
        { submittedAt: { not: null } },
        { status: { in: ["SUBMITTED", "APPROVED", "RETURNED"] } },
      ] } },
    },
  });
}
