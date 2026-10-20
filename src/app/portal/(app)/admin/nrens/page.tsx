import { ActionForm } from "@/components/ActionForm";
import { db } from "@/lib/db";
import { saveNren } from "../../../actions/admin";

export const metadata = { title: "NRENs" };

type N = Awaited<ReturnType<typeof db.nren.findMany>>[number];

function NrenFields({ n }: { n?: N }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {n && <input type="hidden" name="id" value={n.id} />}
      <div><label className="label">Short name</label><input name="name" defaultValue={n?.name} required className="input" /></div>
      <div className="sm:col-span-2"><label className="label">Full name</label><input name="fullName" defaultValue={n?.fullName} className="input" /></div>
      <div><label className="label">Country</label><input name="country" defaultValue={n?.country} required className="input" /></div>
      <div><label className="label">Region</label><input name="region" defaultValue={n?.region ?? ""} placeholder="South Asia" className="input" /></div>
      <div><label className="label">Website</label><input name="website" type="url" defaultValue={n?.website ?? ""} className="input" /></div>
      <div><label className="label">ASN(s)</label><input name="asns" defaultValue={n?.asns ?? ""} placeholder="AS38229" className="input" /></div>
      <div><label className="label">Main domain</label><input name="mainDomain" defaultValue={n?.mainDomain ?? ""} placeholder="learn.ac.lk" className="input" /></div>
      <div><label className="label">CSIRT / CERT name</label><input name="csirtName" defaultValue={n?.csirtName ?? ""} className="input" /></div>
      <div><label className="label">Identity federation</label><input name="federation" defaultValue={n?.federation ?? ""} className="input" /></div>
      {n && <div><label className="label">Anonymous label</label><input name="anonLabel" defaultValue={n.anonLabel} className="input" /></div>}
      <div>
        <label className="label">Publication</label>
        <select name="consent" defaultValue={n?.consent ?? "ANONYMISED"} className="input">
          <option value="NAMED">Named</option>
          <option value="ANONYMISED">Anonymised</option>
          <option value="HIDDEN">Not shown</option>
        </select>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={n?.active ?? true} /> Active</label>
    </div>
  );
}

export default async function Nrens() {
  const nrens = await db.nren.findMany({ include: { _count: { select: { users: true } } }, orderBy: { name: "asc" } });
  return (
    <div className="space-y-6">
      <h1 className="h1">NRENs</h1>
      <p className="text-sm text-muted">Publication is normally chosen by each NREN&apos;s approver in the portal; admins can set it here when agreed by email.</p>
      <ul className="space-y-3">
        {nrens.map((n) => (
          <li key={n.id}>
            <details className="card">
              <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2">
                <span><strong>{n.name}</strong> · {n.fullName} · {n.country}</span>
                <span className="text-sm text-muted">
                  {n.consent.toLowerCase()} ({n.anonLabel}) · {n._count.users} user(s) {n.active ? "" : "· inactive"}
                </span>
              </summary>
              <div className="mt-4">
                <ActionForm action={saveNren} submitLabel="Save NREN" className="space-y-3">
                  <NrenFields n={n} />
                </ActionForm>
              </div>
            </details>
          </li>
        ))}
      </ul>
      <div className="card">
        <h2 className="h2">Add NREN</h2>
        <div className="mt-4">
          <ActionForm action={saveNren} submitLabel="Add NREN" className="space-y-3">
            <NrenFields />
          </ActionForm>
        </div>
      </div>
    </div>
  );
}
