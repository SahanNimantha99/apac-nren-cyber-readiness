import Link from "next/link";
import { Paragraphs } from "@/components/Paragraphs";
import { db } from "@/lib/db";

export const metadata = { title: "Contact" };

export default async function Contact() {
  const page = await db.page.findUnique({ where: { key: "contact" } });
  return (
    <div className="container-page max-w-3xl py-12">
      <h1 className="h1">{page?.title ?? "Contact"}</h1>
      <div className="mt-6 text-lg">{page && <Paragraphs text={page.body} />}</div>
      <div className="card mt-8 bg-brand-soft">
        <h2 className="font-semibold">Join the benchmark</h2>
        <p className="mt-1 text-sm">
          NREN staff can request a portal account. The project team approves each request and links it to your NREN.
        </p>
        <Link href="/portal/signup" className="btn-primary mt-4">Request portal access</Link>
      </div>
    </div>
  );
}
