import Link from "next/link";
import { GuideView } from "@/components/help";
import { PrintButton } from "@/components/PrintButton";
import { PageHeader } from "@/components/ui";
import { ADMIN_GUIDE, NREN_GUIDE } from "@/lib/help-content";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Help & guide" };

export default async function Help({ searchParams }: { searchParams: Promise<{ guide?: string }> }) {
  const user = await requireUser();
  if(user.role === "VIEWER") return <div className="space-y-5"><h1 className="h1">Project viewer guide</h1><p className="card">Your account has read-only access to named NREN results across the project. Choose a year or NREN to see approved scores, recommendations, history and technical check summaries. Download summary CSV files from the results page.</p><p className="card">Named internal results are confidential. Public anonymity settings still apply. This role cannot edit assessments, review submissions, publish results, change users or download raw answers and private evidence.</p><Link href="/portal/viewer" className="btn-primary">View NREN results</Link></div>;
  const isAdmin = user.role === "ADMIN";
  const sp = await searchParams;
  // NREN users see only their guide; admins can switch between both.
  const guide = isAdmin && sp.guide !== "nren" ? ADMIN_GUIDE : NREN_GUIDE;

  return (
    <div className="space-y-6">
      <PageHeader title="Help & guide" intro={`For ${guide.audience.toLowerCase()}.`} actions={<PrintButton label="Print / save as PDF" />} />
      {isAdmin && (
        <nav aria-label="Guides" className="flex gap-2 print:hidden">
          <Link href="/portal/help?guide=admin" className={`pill ${guide.id === "admin" ? "bg-brand text-brand-ink" : "bg-sunken"}`}>Admin guide</Link>
          <Link href="/portal/help?guide=nren" className={`pill ${guide.id === "nren" ? "bg-brand text-brand-ink" : "bg-sunken"}`}>NREN user guide</Link>
        </nav>
      )}
      <GuideView guide={guide} />
      <p className="text-sm text-muted">
        Still stuck? Contact the project team through the <Link href="/contact" className="text-brand hover:underline">contact page</Link>.
      </p>
    </div>
  );
}
