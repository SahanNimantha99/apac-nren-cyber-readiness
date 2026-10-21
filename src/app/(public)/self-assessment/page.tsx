import { Clock, Gauge, Lock } from "lucide-react";
import { PublicPageHeader } from "@/components/PublicPageHeader";
import { SelfAssessment } from "@/components/SelfAssessment";
import { db } from "@/lib/db";
import { questionsFor } from "@/lib/portal";
import { publishedScores, publishedYears, regionalAverage } from "@/lib/public-data";
import { getScoringSettings } from "@/lib/scoring";

export const metadata = {
  title: "Self-assessment",
  description: "Free cybersecurity readiness self-assessment for research and education networks. 19 questions, instant results, nothing stored.",
};

const FACTS = [
  { icon: Gauge, text: "19 questions across 7 domains" },
  { icon: Clock, text: "About 15 minutes" },
  { icon: Lock, text: "Private: nothing is sent or stored" },
];

export default async function SelfAssessmentPage() {
  const latestQ = await db.question.findFirst({ orderBy: { year: "desc" } });
  const questions = latestQ ? await questionsFor(latestQ.year) : [];
  const scoring = await getScoringSettings();
  const years = await publishedYears();
  const year = years[years.length - 1] ?? null;
  const regional = year ? regionalAverage(await publishedScores(year)) : null;

  return (
    <>
      <PublicPageHeader
        image="banner-binary-lock"
        eyebrow="Free tool"
        title="NREN cybersecurity self-assessment"
        intro="The same questions as the APAC NREN Cybersecurity Readiness Benchmark. Pick the statement that best describes your network today, one domain at a time, and get your Readiness Index, a domain profile and a phased improvement roadmap."
      >
        <ul className="flex flex-wrap gap-2">
          {FACTS.map((f) => (
            <li key={f.text} className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-sm font-medium text-white backdrop-blur">
              <f.icon className="h-4 w-4 text-accent" aria-hidden /> {f.text}
            </li>
          ))}
        </ul>
      </PublicPageHeader>
      <div className="container-page py-8 sm:py-10">
        <SelfAssessment
          questions={questions.map((q) => ({ code: q.code, domainKey: q.domain.key, text: q.text, help: q.help, options: q.opts }))}
          weights={scoring.weights}
          aggregation={scoring.aggregation}
          regional={regional}
          year={year}
        />
      </div>
    </>
  );
}
