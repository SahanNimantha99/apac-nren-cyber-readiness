// Copies question text and answer options from src/lib/framework-data.ts into
// the question bank for the given years. This overwrites edits made in
// Admin → Question bank for those years, so run it only when framework-data.ts
// is the source of truth (e.g. after confirming wording against the survey form).
//
//   npx tsx scripts/sync-questions.ts 2026 2027
import { PrismaClient } from "@prisma/client";
import { DOMAINS } from "../src/lib/framework-data";

const db = new PrismaClient();

async function main() {
  const years = process.argv.slice(2).map(Number).filter((y) => y >= 2026);
  if (!years.length) {
    console.error("Usage: npx tsx scripts/sync-questions.ts <year> [year…]");
    process.exit(1);
  }
  for (const year of years) {
    let n = 0;
    for (const d of DOMAINS) {
      for (const q of d.questions) {
        const res = await db.question.updateMany({
          where: { code: q.code, year },
          data: { text: q.text, help: q.help ?? null, checkKey: q.checkKey ?? null, options: JSON.stringify(q.options) },
        });
        n += res.count;
      }
    }
    await db.auditLog.create({ data: { action: "questions.synced", target: String(year), detail: `${n} questions from framework-data.ts` } });
    console.log(`${year}: ${n} questions updated`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
