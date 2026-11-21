import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

import { getPublicAccount } from "@/lib/public-session";

// Public pages read published data from the database on each request.
export const dynamic = "force-dynamic";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const account = await getPublicAccount();
  return (
    <>
      {/* Shared URL is also loaded by the Flask document under its self-only CSP. */}
      {/* eslint-disable-next-line @next/next/no-css-tags */}
      <link rel="stylesheet" href="/navigation/header.css" precedence="navigation" />
      <SiteHeader account={account} />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter account={account} />
    </>
  );
}
