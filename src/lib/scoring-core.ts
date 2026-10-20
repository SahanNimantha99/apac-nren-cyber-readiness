import { DOMAINS, MATURITY_LEVELS, domainOf, roadmapStage, type Option } from "./framework-data";

// Pure scoring functions, safe to use in the browser (live estimate, public
// self-assessment) and on the server.
//
// Method (Phase 1 Literature Review §2.7, OECD/JRC composite indicators):
//  1. Domain level (1–5) = mean of the answered question levels in that domain.
//     Blank / "don't know" answers are left out, never coded as Level 1.
//  2. Domains are combined with a weighted geometric mean (default), so a very
//     weak domain cannot be fully compensated by strong ones.
//  3. Min–max normalisation to 0–100: level 1 → 0, level 5 → 100.

export type AnswerInput = { questionCode: string; level: number };
export type Aggregation = "geometric" | "arithmetic";

export function domainScores(answers: AnswerInput[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const d of DOMAINS) {
    const levels = answers.filter((a) => domainOf(a.questionCode) === d.key && a.level >= 1 && a.level <= 5).map((a) => a.level);
    out[d.key] = levels.length ? round1(levels.reduce((s, l) => s + l, 0) / levels.length) : 1;
  }
  return out;
}

export function readinessIndex(domains: Record<string, number>, weights: Record<string, number>, aggregation: Aggregation = "geometric"): number {
  let wsum = 0;
  let acc = 0;
  for (const [key, level] of Object.entries(domains)) {
    const w = weights[key] ?? 1;
    if (w <= 0) continue;
    wsum += w;
    acc += aggregation === "geometric" ? w * Math.log(Math.max(1, level)) : w * level;
  }
  if (!wsum) return 0;
  const mean = aggregation === "geometric" ? Math.exp(acc / wsum) : acc / wsum;
  return round1(((mean - 1) / 4) * 100);
}

export function overallLevel(index: number) {
  const level = Math.min(5, Math.max(1, Math.floor(index / 20.0001) + 1));
  return MATURITY_LEVELS[level - 1];
}

/** Domain-level advice for the three weakest domains (safe to show publicly). */
export function recommendations(domains: Record<string, number>): string[] {
  return weakestDomains(domains, 3).map((d) => `${d.name}: ${d.tip}`);
}

export function weakestDomains(domains: Record<string, number>, n = 3) {
  return DOMAINS.map((d) => ({ ...d, level: domains[d.key] ?? 1 }))
    .sort((a, b) => a.level - b.level)
    .slice(0, n);
}

export type NextStep = {
  code: string;
  domainKey: string;
  question: string;
  current: number;
  next: Option;
  stage: ReturnType<typeof roadmapStage>;
};

/**
 * Question-level next steps: for each answered question below Level 5, the
 * wording of the next level up, ordered weakest first. Confidential: it reveals
 * answers, so use it only inside the portal or the private self-assessment.
 */
export function nextSteps(
  answers: AnswerInput[],
  questions: { code: string; text: string; options: Option[] }[],
): NextStep[] {
  const steps: NextStep[] = [];
  for (const a of answers) {
    if (a.level < 1 || a.level >= 5) continue;
    const q = questions.find((x) => x.code === a.questionCode);
    const next = q?.options.find((op) => op.level === a.level + 1);
    if (!q || !next) continue;
    steps.push({ code: q.code, domainKey: domainOf(q.code)!, question: q.text, current: a.level, next, stage: roadmapStage(a.level) });
  }
  return steps.sort((x, y) => x.current - y.current || x.code.localeCompare(y.code, undefined, { numeric: true }));
}

export function computeAll(answers: AnswerInput[], weights: Record<string, number>, aggregation: Aggregation = "geometric") {
  const domains = domainScores(answers);
  return {
    domains,
    overall: readinessIndex(domains, weights, aggregation),
    recommendations: recommendations(domains),
  };
}

export function round1(n: number) {
  return Math.round(n * 10) / 10;
}
