import type { Prisma } from "@prisma/client";
import { DOMAINS } from "./framework-data";

/** Stop stale numeric answer definitions being scored as if they were the workbook. */
export async function assertWorkbookBank(db: Prisma.TransactionClient, year: number) {
  let rows = await db.question.findMany({ where: { year }, include: { domain: true } });
  if (!rows.length) {
    const earlier = await db.question.findFirst({ where: { year: { lt: year } }, orderBy: { year: "desc" } });
    if (earlier) rows = await db.question.findMany({ where: { year: earlier.year }, include: { domain: true } });
  }
  const canonical = DOMAINS.flatMap((d) => d.questions.map((q, order) => ({ ...q, order, domainKey: d.key })));
  const matches = rows.length === canonical.length && canonical.every((q) => {
    const row = rows.find((r) => r.code === q.code);
    if (!row || row.text !== q.text || row.domain.key !== q.domainKey || row.order !== q.order) return false;
    const options = JSON.parse(row.options) as { level: number; label: string }[];
    return options.length === q.options.length && options.every((o, i) => o.level === q.options[i].level && o.label === q.options[i].label);
  });
  if (!matches) throw new Error(`The ${year} question bank needs the workbook upgrade. Run scripts/upgrade-workbook.ts before editing or approving answers.`);
}
