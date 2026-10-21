import Image from "next/image";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

/** Background photos for the title band, in public/images/site. Swap the files to change them. */
export type HeaderImage =
  | "banner-padlock-net" | "banner-shield-stream" | "banner-globe" | "banner-binary-lock" | "banner-cloud"
  | "banner-datacenter" | "banner-soc" | "banner-ai" | "banner-hacker";

/** Title band at the top of every public page: photo background, breadcrumb, label, heading, intro and actions. */
export function PublicPageHeader({
  eyebrow,
  title,
  intro,
  crumb,
  image = "banner-padlock-net",
  children,
}: {
  eyebrow?: string;
  title: ReactNode;
  intro?: ReactNode;
  /** Breadcrumb label; defaults to the title when it is plain text. */
  crumb?: string;
  image?: HeaderImage;
  children?: ReactNode;
}) {
  const here = crumb ?? (typeof title === "string" ? title : undefined);
  return (
    <section className="relative isolate overflow-hidden bg-footer text-white">
      <Image src={`/images/site/${image}.webp`} alt="" fill priority sizes="100vw" className="-z-20 object-cover object-center" />
      <div className="photo-overlay absolute inset-0 -z-10" aria-hidden />
      <div className="container-page py-12 sm:py-16">
        {here && (
          <nav aria-label="Breadcrumb" className="mb-5">
            <ol className="flex items-center gap-1.5 text-xs font-medium text-white/70">
              <li><Link href="/" className="hover:text-white">Home</Link></li>
              <li aria-hidden><ChevronRight className="h-3.5 w-3.5" /></li>
              <li aria-current="page" className="text-white">{here}</li>
            </ol>
          </nav>
        )}
        {eyebrow && (
          <p className="eyebrow [--eyebrow-color:rgb(255_255_255/0.88)]">{eyebrow}</p>
        )}
        <h1 className="mt-4 max-w-3xl text-4xl font-extrabold tracking-tight text-balance sm:text-5xl">{title}</h1>
        {intro && <div className="mt-4 max-w-3xl text-lg leading-relaxed text-white/80 [&_strong]:text-white">{intro}</div>}
        {children && (
          <div className="mt-7 flex flex-wrap items-end gap-3 [&_.label]:text-white/85 [&_.btn-secondary]:border-white/25 [&_.btn-secondary]:bg-white/10 [&_.btn-secondary]:text-white [&_.btn-secondary:hover]:bg-white/20">
            {children}
          </div>
        )}
      </div>
    </section>
  );
}
