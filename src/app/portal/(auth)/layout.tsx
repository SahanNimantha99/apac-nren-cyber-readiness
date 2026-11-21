import { SessionChangeNotice } from "@/components/SessionChangeNotice";
import Image from "next/image";
import Link from "next/link";
import { Award, Lock, ShieldCheck } from "lucide-react";
import { LogoMark } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";

export const dynamic = "force-dynamic";

const POINTS = [
  { icon: ShieldCheck, text: "Update your NREN's readiness answers once a year, with evidence." },
  { icon: Award, text: "See your Readiness Index, domain levels and benchmark badge." },
  { icon: Lock, text: "Two-factor sign-in. Your answers are visible only to your NREN and the project team." },
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main id="main" className="grid flex-1 lg:grid-cols-[1fr_1.1fr]">
      <SessionChangeNotice />
      <aside className="relative isolate hidden overflow-hidden bg-footer p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <Image src="/images/site/photo-hacker-lock.webp" alt="" fill priority sizes="50vw" className="-z-20 object-cover object-[62%_center]" />
        <div className="photo-overlay absolute inset-0 -z-10" aria-hidden />
        <Link href="/" className="relative flex items-center gap-2.5 font-bold">
          <span className="rounded-xl bg-white p-1"><LogoMark className="h-8 w-8" /></span>
          APAC NREN Cyber Readiness
        </Link>
        <div className="relative max-w-md">
          <h2 className="text-3xl font-bold tracking-tight">The NREN portal</h2>
          <ul className="mt-8 space-y-5">
            {POINTS.map((p) => (
              <li key={p.text} className="flex gap-3 text-white/85">
                <p.icon className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden />
                {p.text}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-white/60">Supported by the APNIC Foundation.</p>
      </aside>
      <div className="flex flex-col bg-sunken">
        <div className="flex items-center justify-between p-4 sm:p-6">
          <Link href="/" className="flex items-center gap-2 font-bold lg:invisible">
            <LogoMark className="h-8 w-8" />
            <span className="text-sm">APAC NREN Cyber Readiness</span>
          </Link>
          <ThemeToggle />
        </div>
        <div className="flex flex-1 flex-col items-center justify-center px-4 pb-16">{children}</div>
      </div>
    </main>
  );
}
