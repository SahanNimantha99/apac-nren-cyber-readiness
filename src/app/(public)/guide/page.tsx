import { getPublicAccount } from "@/lib/public-session";
import { PublicPageHeader } from "@/components/PublicPageHeader";
import Link from "next/link";
import { GuideView } from "@/components/help";
import { NREN_GUIDE } from "@/lib/help-content";

export const metadata = {
  title: "How the NREN portal works",
  description: "Guide for NREN staff: getting access, completing the annual assessment, evidence, review and publication.",
};

export default async function PublicGuide() {
  const account = await getPublicAccount();
  return (
    <>
    <PublicPageHeader image="banner-ai" eyebrow="Guide" title="How the NREN portal works">
      <Link href="/portal/signup" className="btn-primary">Request access</Link>
      <Link href={account?.href ?? "/portal/login"} className="btn-secondary">{account?.label ?? "Sign in"}</Link>
    </PublicPageHeader>
    <div className="container-page py-10">
      <div>
        <GuideView guide={NREN_GUIDE} />
      </div>
    </div>
    </>
  );
}
