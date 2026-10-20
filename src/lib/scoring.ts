import { db } from "./db";
import { DEFAULT_WEIGHTS } from "./framework-data";
import type { Aggregation } from "./scoring-core";

export type ScoringSettings = {
  weights: Record<string, number>;
  aggregation: Aggregation;
  version: string;
  note: string;
};

export const DEFAULT_SCORING: ScoringSettings = {
  weights: DEFAULT_WEIGHTS,
  aggregation: "geometric",
  version: "2026.1",
  note: "Equal domain weights and geometric-mean aggregation (OECD/JRC method). Weights will be updated with the expert importance weights from the APAN62 Budget Allocation exercise once they are final.",
};

export async function getScoringSettings(): Promise<ScoringSettings> {
  const row = await db.setting.findUnique({ where: { key: "scoring" } });
  if (!row) return DEFAULT_SCORING;
  try {
    return { ...DEFAULT_SCORING, ...JSON.parse(row.value) };
  } catch {
    return DEFAULT_SCORING;
  }
}

export * from "./scoring-core";
