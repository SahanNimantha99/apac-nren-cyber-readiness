import type { Prisma } from "@prisma/client";
import { DOMAINS } from "./framework-data";
import catalog from "../../services/registry-checker/survey-catalog.json";
export const CHECK_QUESTIONS = ["4.1", "4.2", "7.1", "3.3", "5.2"];
type Principal = { id: string; role: string; nren: { slug: string } | null };
type Question = { code: string; text: string; options: string };
type Submission = { status: string; round: { year: number; isBaseline?: boolean }; answers: { questionCode: string; level: number }[] };
export type Comparison = { status: string; year?: number; source?: string; responses?: Record<string, { answer: string; level: number | null; status?: string }>[] };
export function mayCompare(user: Principal, slug: string) {
  return user.role === "ADMIN" || (["EDITOR", "APPROVER"].includes(user.role) && user.nren?.slug === slug);
}
function options(q: Question): { level: number; label: string }[] {
  try {
    const value: unknown = JSON.parse(q.options);
    if (!Array.isArray(value) || value.length !== 5 || !value.every(o => o && typeof o.label === "string" && Number.isInteger(o.level) && o.level >= 1 && o.level <= 5) || new Set(value.map(o => o.level)).size !== 5) return [];
    return value;
  } catch { return []; }
}
/** One eligible approved year per NREN; never blend years or infer changed semantics. */
export function selectComparison(submissions: Submission[], banks: Map<number, Question[]>): Comparison {
  for (const sub of [...submissions].filter(s => s.status === "APPROVED").sort((a,b) => b.round.year-a.round.year)) {
    const bank = banks.get(sub.round.year) ?? [];
    const valid = (q: Question) => sub.answers.some(a => a.questionCode === q.code && options(q).some(o => o.level === a.level));
    const partialBaseline = sub.round.year === 2026 && sub.round.isBaseline === true;
    if (!bank.length || (partialBaseline
      ? DOMAINS.some(d => !bank.some(q => d.questions.some(c => c.code === q.code) && valid(q)))
      : bank.some(q => !valid(q)))) continue;
    const response: Record<string, { answer: string; level: number | null; status?: string }> = {};
    for (const code of CHECK_QUESTIONS) {
      const question = bank.find(q => q.code === code), answer = sub.answers.find(a => a.questionCode === code);
      const canonical = DOMAINS.flatMap(d => d.questions).find(q => q.code === code)!;
      const opts = question ? options(question) : [];
      const compatible = question?.text === canonical.text && opts.length === canonical.options.length && opts.every(o => canonical.options.some(c => c.level === o.level && c.label === o.label));
      response[code] = compatible && answer ? {answer: opts.find(o => o.level === answer.level)!.label, level: answer.level} : {answer:"",level:null,status:compatible ? "Survey answer not scored" : "Not covered by survey (question mapping unavailable)"};
    }
    return {status:"available",year:sub.round.year,source:"approved assessment",responses:[response]};
  }
  return {status:"baseline"};
}
export async function registryComparison(db: Prisma.TransactionClient, user: Principal, slug: string): Promise<Comparison> {
  if (!mayCompare(user,slug)) return {status:"Survey comparison restricted to your NREN"};
  const nren = await db.nren.findUnique({where:{slug},select:{id:true}});
  if (!nren) return {status:"Survey data unavailable"};
  const submissions = await db.submission.findMany({where:{nrenId:nren.id,status:"APPROVED"},include:{round:true,answers:{select:{questionCode:true,level:true}}},orderBy:{round:{year:"desc"}}});
  const questions = await db.question.findMany({where:{year:{in:submissions.map(s=>s.round.year)}},select:{year:true,code:true,text:true,options:true}});
  const banks = new Map<number,Question[]>();for(const q of questions)banks.set(q.year,[...(banks.get(q.year)??[]),q]);
  return selectComparison(submissions,banks);
}
export function comparisonSlug(name: unknown): string | null {
  if(typeof name!=="string")return null;
  const norm=(s:string)=>s.replaceAll("’","'").toLowerCase().trim().replace(/\s+/g," ");
  const matches=catalog.filter(n=>[n.slug,n.name,n.fullName,...n.aliases].some(v=>norm(v)===norm(name)));
  return matches.length===1?matches[0].slug:null;
}
