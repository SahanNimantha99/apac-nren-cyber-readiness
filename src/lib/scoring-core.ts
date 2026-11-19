import { DOMAINS, MATURITY_LEVELS, domainOf, roadmapStage, type Option } from "./framework-data";

// Pure scoring functions, safe to use in the browser (live estimate, public
// self-assessment) and on the server.
//
// Final workbook method: average answered levels without intermediate rounding;
// each domain score is its level × 20, and the overall score is the equal mean
// of all seven domain scores. Missing domains are absent, never Level 1.
export type AnswerInput = { questionCode: string; level: number };
// Retained in the call signature for existing integrations. Settings cannot
// override the final workbook method.
export type Aggregation = "geometric" | "arithmetic";

export function domainScores(answers: AnswerInput[]): Record<string, number> {
  const valid = new Map(answers.filter((a) => domainOf(a.questionCode) && Number.isInteger(a.level) && a.level >= 1 && a.level <= 5).map((a) => [a.questionCode, a.level]));
  const out: Record<string, number> = {};
  for (const d of DOMAINS) {
    const levels = d.questions.flatMap((q) => valid.has(q.code) ? [valid.get(q.code)!] : []);
    if (levels.length) out[d.key] = levels.reduce((sum, level) => sum + level, 0) / levels.length;
  }
  return out;
}

export function readinessIndex(domains: Record<string, number>, _weights?: Record<string, number>, _aggregation?: Aggregation): number | null {
  void _weights;
  void _aggregation;
  const levels = DOMAINS.map((d) => domains[d.key]);
  if (levels.some((level) => !Number.isFinite(level) || level < 1 || level > 5)) return null;
  return levels.reduce((sum, level) => sum + level * 20, 0) / DOMAINS.length;
}

export function overallLevel(index: number) {
  const level = Math.min(5, Math.max(1, Math.floor(index / 20 + 1e-10)));
  return MATURITY_LEVELS[level - 1];
}

/** Domain-level advice for the three weakest domains (safe to show publicly). */
export function recommendations(domains: Record<string, number>): string[] {
  return weakestDomains(domains, 3).map((d) => `${d.name}: ${d.tip}`);
}

export function weakestDomains(domains: Record<string, number>, n = 3) {
  return DOMAINS.filter((d) => Number.isFinite(domains[d.key])).map((d) => ({ ...d, level: domains[d.key] }))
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

export function computeAll(answers: AnswerInput[], weights: Record<string, number> = {}, aggregation: Aggregation = "arithmetic") {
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
