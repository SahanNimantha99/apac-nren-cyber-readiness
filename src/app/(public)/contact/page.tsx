import Image from "next/image";
import Link from "next/link";
import { Building2, GraduationCap, Network, Users } from "lucide-react";
import { Paragraphs } from "@/components/Paragraphs";
import { PublicPageHeader } from "@/components/PublicPageHeader";
import { db } from "@/lib/db";

export const metadata = { title: "Contact" };

// Project lead shown on the Contact page. Edit here to change the details.
const LEAD = {
  name: "Roshan G. Ragel",
  credentials: "BSc Eng, PhD",
  photo: "/images/roshan-ragel.jpg",
  roles: [
    { icon: GraduationCap, title: "Professor, Computer Engineering", org: "University of Peradeniya" },
    { icon: Building2, title: "Consultant CEO", org: "Lanka Education and Research Network (LEARN)" },
    { icon: Network, title: "Chair, Steering Committee", org: "Asi@Connect Project" },
    { icon: Users, title: "Board Member", org: "Asia Pacific Advanced Network (APAN)" },
  ],
};

export default async function Contact() {
  const page = await db.page.findUnique({ where: { key: "contact" } });
  return (
    <>
      <PublicPageHeader image="banner-datacenter" eyebrow="Get in touch" title={page?.title ?? "Contact"} />
      <div className="container-page grid gap-8 py-10 lg:grid-cols-[1.15fr_1fr]">
        <section aria-labelledby="lead-heading" className="card p-6 sm:p-8">
          <p id="lead-heading" className="eyebrow">Research Fellow</p>
          <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-end">
            <Image
              src={LEAD.photo}
              alt={`Portrait of ${LEAD.name}`}
              width={600}
              height={750}
              priority
              sizes="(min-width: 640px) 160px, 140px"
              className="h-[175px] w-[140px] shrink-0 rounded-2xl object-cover shadow-float ring-1 ring-line sm:h-[200px] sm:w-[160px]"
            />
            <div className="pb-1">
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">{LEAD.name}</h2>
              <p className="mt-1 text-sm text-muted">{LEAD.credentials}</p>
            </div>
          </div>
          <ul className="mt-6 divide-y divide-line border-t border-line">
            {LEAD.roles.map((r) => (
              <li key={r.title} className="flex gap-3 py-3.5">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand">
                  <r.icon className="h-[18px] w-[18px]" aria-hidden />
                </span>
                <span>
                  <span className="block font-medium">{r.title}</span>
                  <span className="block text-sm text-muted">{r.org}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <div className="space-y-6">
          {page?.body && (
            <div className="text-lg">
              <Paragraphs text={page.body} />
            </div>
          )}
          <div className="card bg-brand-soft">
            <h2 className="font-semibold">Join the benchmark</h2>
            <p className="mt-1 text-sm">
              NREN staff can request a portal account. The project team approves each request and links it to your NREN.
            </p>
            <Link href="/portal/signup" className="btn-primary mt-4">Request portal access</Link>
          </div>
        </div>
      </div>
      <section aria-labelledby="team-heading" className="container-page pb-10">
        <h2 id="team-heading" className="text-2xl font-bold tracking-tight sm:text-3xl">Project Team</h2>
        <ul className="mt-5 grid gap-5 sm:grid-cols-2">
          <li className="card flex flex-col items-center gap-4 p-6 text-center sm:p-8">
            <div className="h-[175px] w-[140px] shrink-0 sm:h-[200px] sm:w-[160px]">
              <Image
                src="/images/sahan-nimantha.jpg"
                alt=""
                width={1200}
                height={1600}
                unoptimized
                style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "center" }}
              />
            </div>
            <h3 className="text-lg font-semibold">Sahan Nimantha</h3>
          </li>
          <li className="card flex flex-col items-center gap-4 p-6 text-center sm:p-8">
            <div className="h-[175px] w-[140px] shrink-0 sm:h-[200px] sm:w-[160px]">
              <Image
                src="/images/hasindu-sirimanne.jpg"
                alt=""
                width={1080}
                height={1620}
                unoptimized
                style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "center bottom" }}
              />
            </div>
            <h3 className="text-lg font-semibold">Hasindu Sirimanne</h3>
          </li>
        </ul>
      </section>
    </>
  );
}
