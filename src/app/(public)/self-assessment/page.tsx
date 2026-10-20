import { SelfAssessment } from "@/components/SelfAssessment";
import { db } from "@/lib/db";
import { DOMAINS } from "@/lib/framework-data";
import { questionsFor } from "@/lib/portal";
import { publishedScores, publishedYears, regionalAverage } from "@/lib/public-data";
import { getScoringSettings } from "@/lib/scoring";

export const metadata = {
  title: "Self-assessment",
  description: "Free cybersecurity readiness self-assessment for research and education networks. 19 questions, instant results, nothing stored.",
};

export default async function SelfAssessmentPage() {
  const latestQ = await db.question.findFirst({ orderBy: { year: "desc" } });
  const questions = latestQ ? await questionsFor(latestQ.year) : [];
  const scoring = await getScoringSettings();
  const years = await publishedYears();
  const year = years[years.length - 1] ?? null;
  const regional = year ? regionalAverage(await publishedScores(year)) : null;

  return (
    <div className="container-page py-12">
      <h1 className="h1">NREN cybersecurity self-assessment</h1>
      <p className="lead mt-3 max-w-3xl">
        The same 19 questions as the APAC NREN Cybersecurity Readiness Benchmark. Pick the statement that best describes
        your network today. Your Readiness Index, domain levels and next steps update as you go. It takes about 15 minutes.
      </p>
      <div className="mt-8">
        <SelfAssessment
          questions={questions.map((q) => ({ code: q.code, domainKey: q.domain.key, text: q.text, help: q.help, options: q.opts }))}
          domains={DOMAINS.map((d) => ({ key: d.key, name: d.name }))}
          weights={scoring.weights}
          aggregation={scoring.aggregation}
          regional={regional}
          year={year}
        />
      </div>
    </div>
  );
}
