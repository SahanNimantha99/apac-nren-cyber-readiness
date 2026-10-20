import Link from "next/link";
import { db } from "@/lib/db";
import { PUBLIC_CHECKS } from "@/lib/framework-data";
import { saveCheck } from "../../../actions/admin";
import { HelpTip } from "@/components/help";

export const metadata = { title: "Technical checks" };

const CHECK_STYLE: Record<string, string> = {
  PASS: "bg-ok-soft",
  PARTIAL: "bg-warn-soft",
  FAIL: "bg-bad-soft",
  NO_DATA: "bg-sunken",
  NOT_APPLICABLE: "bg-sunken",
};

export default async function Checks({ searchParams }: { searchParams: Promise<{ nren?: string }> }) {
  const sp = await searchParams;
  const nrens = await db.nren.findMany({ where: { active: true }, include: { checks: true }, orderBy: { name: "asc" } });
  const selected = nrens.find((n) => n.id === sp.nren);

  return (
    <div className="space-y-6">
      <h1 className="h1">Technical verification</h1>
      <HelpTip topic="admin-checks" />
      <p className="max-w-3xl text-sm text-muted">
        Passive checks against public registries only (never scan an NREN&apos;s systems). A <strong>pass</strong> marks
        the matching survey answers as verified on the scorecard. Always record the date and keep the evidence link or
        screenshot name. Re-run the checks at least once per round.
      </p>

      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="table min-w-[960px]">
          <thead>
            <tr>
              <th>NREN</th>
              {Object.entries(PUBLIC_CHECKS).map(([k, c]) => (
                <th key={k} title={`${c.label} (${c.source})`} className="text-center">{k}</th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {nrens.map((n) => (
              <tr key={n.id}>
                <th scope="row" className="bg-paper">
                  {n.name}
                  <span className="block text-xs font-normal text-muted">{n.asns ?? "ASN unknown"} · {n.mainDomain ?? "domain unknown"}</span>
                </th>
                {Object.keys(PUBLIC_CHECKS).map((k) => {
                  const c = n.checks.find((x) => x.checkKey === k);
                  return (
                    <td key={k} className={`text-center text-xs ${c ? CHECK_STYLE[c.result] : ""}`} title={c?.detail ?? ""}>
                      {c ? (
                        <>
                          <strong>{c.result.replace("_", " ").toLowerCase()}</strong>
                          {c.signal && <span className="block text-muted">{c.signal}</span>}
                        </>
                      ) : (
                        <span className="text-muted">–</span>
                      )}
                    </td>
                  );
                })}
                <td className="text-right">
                  <Link href={`?nren=${n.id}#edit`} className="text-sm text-brand hover:underline">Edit</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selected && (
        <section id="edit" className="card">
          <h2 className="h2">{selected.name}: record checks</h2>
          <p className="mt-1 text-sm text-muted">ASN(s): {selected.asns ?? "–"} · Domain: {selected.mainDomain ?? "–"} · CSIRT: {selected.csirtName ?? "–"} · Federation: {selected.federation ?? "–"}</p>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            {Object.entries(PUBLIC_CHECKS).map(([k, meta]) => {
              const c = selected.checks.find((x) => x.checkKey === k);
              return (
                <form key={k} action={saveCheck} className="rounded-md border border-line p-3">
                  <input type="hidden" name="nrenId" value={selected.id} />
                  <input type="hidden" name="checkKey" value={k} />
                  <p className="font-semibold">{meta.label}</p>
                  <p className="text-xs text-muted">Source: {meta.source}{c && ` · last checked ${c.checkedAt.toLocaleDateString("en-GB")}`}</p>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    <select name="result" defaultValue={c?.result ?? ""} className="input" aria-label={`${k} result`}>
                      <option value="">Not checked</option>
                      <option value="PASS">Pass</option>
                      <option value="PARTIAL">Partial</option>
                      <option value="FAIL">Fail / not listed</option>
                      <option value="NO_DATA">No public data</option>
                      <option value="NOT_APPLICABLE">Not applicable</option>
                    </select>
                    <input name="signal" defaultValue={c?.signal ?? ""} placeholder="Maturity signal, e.g. Level 3" className="input" aria-label={`${k} maturity signal`} />
                    <textarea name="detail" defaultValue={c?.detail ?? ""} rows={2} placeholder="What the public data shows" className="input sm:col-span-2" aria-label={`${k} detail`} />
                    <input name="evidence" defaultValue={c?.evidence ?? ""} placeholder="Evidence link or screenshot file name" className="input sm:col-span-2" aria-label={`${k} evidence`} />
                  </div>
                  <button className="btn-secondary mt-2">Save {k}</button>
                </form>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
