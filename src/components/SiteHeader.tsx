"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import Script from "next/script";
import { headerContent, type PublicAccount } from "@/lib/public-navigation";

export function SiteHeader({ account }: { account: PublicAccount }) {
  const path = usePathname();
  useEffect(() => { document.dispatchEvent(new Event("nren-header-mounted")); }, [path, account]);
  return (
    <>
      <header key={path} className="nren-header" dangerouslySetInnerHTML={{ __html: headerContent(path, account) }} />
      <Script src="/navigation/header.js" strategy="afterInteractive" />
    </>
  );
}
