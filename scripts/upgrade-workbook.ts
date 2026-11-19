// Run from the project root. DATABASE_URL must point to the intended database.
// No writes unless --apply is supplied and all conflicts are resolved.
import { mkdirSync, readFileSync, writeFileSync, openSync, closeSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { upgradeWorkbook, type Resolutions } from "../src/lib/workbook-upgrade";

const args = process.argv.slice(2);
const db = new PrismaClient();
async function main() {
  const ri = args.indexOf("--resolutions");
  if (args.some((a, i) => !["--apply", "--resolutions"].includes(a) && !(ri >= 0 && i === ri + 1))) throw new Error("Usage: npx tsx scripts/upgrade-workbook.ts [--apply] [--resolutions data/private/workbook-resolutions.json]");
  const resolutions: Resolutions = ri < 0 ? {} : JSON.parse(readFileSync(args[ri + 1], "utf8"));
  mkdirSync("data/private", { recursive: true });
  // Fail before database writes if the private report directory is read-only.
  closeSync(openSync("data/private/workbook-upgrade-report.json", "a", 0o600));
  const report = await upgradeWorkbook(db, resolutions, args.includes("--apply"));
  writeFileSync("data/private/workbook-upgrade-report.json", JSON.stringify(report, null, 2) + "\n", { mode: 0o600 });
  console.log(`${report.applied ? "Applied" : "Dry run / no changes"}: ${report.questionCount} questions across ${report.years.length} years; ${report.approvedScores} approved scores; ${report.answersRemappedOrReviewed} answer conversions; ${report.conflicts.length} conflicts.`);
  console.log("Private details: data/private/workbook-upgrade-report.json. Keep this file out of Git and public downloads.");
  if (report.conflicts.length) process.exitCode = 1;
}
main().catch((error) => { console.error(error instanceof Error ? error.message : "Upgrade failed"); process.exitCode = 1; }).finally(() => db.$disconnect());
