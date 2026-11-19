import { createHash } from "node:crypto";
import coding from "./survey-coding-2026.json";

export const normalizeSurveyAnswer = (s: string) => s.toLowerCase().replace(/’/g, "'").replace(/\s+/g, " ").trim();
export function codedSurveyAnswer(code: string, answer: string) {
  const key = createHash("sha256").update(`${code}|${normalizeSurveyAnswer(answer)}`).digest("hex");
  return (coding as Record<string, { code: string; level: number; reason: string }>)[key];
}
/** The project owner selected the best reported answer per question for LEARN only. */
export function selectSurveyLevel(slug: string, levels: number[]) {
  if (!levels.length) return null;
  return slug === "learn" ? Math.max(...levels) : Math.min(...levels);
}

export function participationMessage(submission?: { status: string; submittedAt?: Date | null } | null) {
  return submission && (submission.submittedAt || ["SUBMITTED", "APPROVED", "RETURNED"].includes(submission.status))
    ? "Survey submitted; results not published"
    : "Survey not submitted";
}
