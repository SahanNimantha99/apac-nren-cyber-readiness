import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-line bg-wash">
      <div className="container-page grid gap-6 py-8 text-sm text-muted sm:grid-cols-3">
        <div>
          <p className="font-semibold text-ink">APAC NREN Cybersecurity Readiness Benchmark</p>
          <p className="mt-1">An ISIF Asia Fellowship project supported by the APNIC Foundation.</p>
        </div>
        <ul className="space-y-1">
          <li>
            <Link href="/results" className="hover:underline">Benchmark results</Link>
          </li>
          <li>
            <Link href="/self-assessment" className="hover:underline">Free self-assessment</Link>
          </li>
          <li>
            <Link href="/tools" className="hover:underline">Tools and resources</Link>
          </li>
          <li>
            <Link href="/portal/signup" className="hover:underline">Request NREN portal access</Link>
          </li>
          <li>
            <Link href="/guide" className="hover:underline">How the portal works</Link>
          </li>
        </ul>
        <p>Website source code is open source. Content licensed CC BY 4.0 unless stated otherwise.</p>
      </div>
    </footer>
  );
}
