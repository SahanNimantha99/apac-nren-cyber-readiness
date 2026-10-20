import Link from "next/link";
import { GuideView } from "@/components/help";
import { NREN_GUIDE } from "@/lib/help-content";

export const metadata = {
  title: "How the NREN portal works",
  description: "Guide for NREN staff: getting access, completing the annual assessment, evidence, review and publication.",
};

export default function PublicGuide() {
  return (
    <div className="container-page py-12">
      <h1 className="h1">How the NREN portal works</h1>
      <p className="mt-3 flex flex-wrap gap-3">
        <Link href="/portal/signup" className="btn-primary">Request access</Link>
        <Link href="/portal/login" className="btn-secondary">Sign in</Link>
      </p>
      <div className="mt-8">
        <GuideView guide={NREN_GUIDE} />
      </div>
    </div>
  );
}
