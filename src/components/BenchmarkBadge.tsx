import { badgeSvg } from "@/lib/badge";

/** The NREN's Readiness Benchmark badge for a given year, e.g. "2026 Benchmark · 54/100". */
export function BenchmarkBadge({ name, year, index }: { name: string; year: number; index: number }) {
  return (
    <div
      className="w-[300px] max-w-full"
      role="img"
      aria-label={`${name}: APAC NREN Cyber Readiness Benchmark ${year}, ${index.toFixed(0)} out of 100`}
      dangerouslySetInnerHTML={{ __html: badgeSvg(name, year, index) }}
    />
  );
}
