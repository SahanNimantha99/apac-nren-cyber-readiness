import Link from "next/link";

export const dynamic = "force-dynamic";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main id="main" className="flex flex-1 flex-col items-center bg-wash px-4 py-10">
      <Link href="/" className="mb-6 flex items-center gap-2 font-bold">
        <span aria-hidden className="grid h-8 w-8 place-items-center rounded-md bg-brand text-sm text-brand-ink">CR</span>
        APAC NREN Cyber Readiness · Portal
      </Link>
      {children}
    </main>
  );
}
