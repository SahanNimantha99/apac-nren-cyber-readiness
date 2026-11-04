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
  aggregation: "arithmetic",
  version: "2026.workbook.1",
  note: "Final workbook method: each domain is the mean of its answered question levels, multiplied by 20. The overall score is the equal average of the seven domain scores and appears only when every domain has an answer. Verification does not change the score.",
};

export async function getScoringSettings(): Promise<ScoringSettings> {
  return DEFAULT_SCORING;
}

export * from "./scoring-core";
