"use client";
import type { ReactNode, MouseEvent } from "react";
export function ToolRequestLink({
  href,
  className,
  children,
}: {
  href: string;
  className: string;
  children: ReactNode;
}) {
  function identifyClick(event: MouseEvent<HTMLAnchorElement>) {
    if (typeof crypto.randomUUID !== "function") return;
    const target = new URL(href, location.origin);
    target.searchParams.set("request", crypto.randomUUID());
    event.currentTarget.href = target.href;
  }
  return (
    <a
      href={href}
      className={className}
      rel="noopener"
      onClick={identifyClick}
      onAuxClick={identifyClick}
    >
      {children}
    </a>
  );
}
