import { ActionForm } from "@/components/ActionForm";
import { DOMAINS } from "@/lib/framework-data";
import { getScoringSettings } from "@/lib/scoring";
import { saveScoring } from "../../../actions/admin";
import { HelpTip } from "@/components/help";

export const metadata = { title: "Scoring settings" };

export default async function Settings() {
  const s = await getScoringSettings();
  return (
    <div className="card max-w-2xl">
      <h1 className="h2">Readiness Index settings</h1>
      <div className="mt-3"><HelpTip topic="admin-settings" /></div>
      <p className="mt-1 text-sm text-muted">
        Domain weights used to combine the 7 domain levels into the Readiness Index. Enter the expert importance
        weights from the APAN62 Budget Allocation exercise (points out of 100 work directly; weights are normalised).
      </p>
      <div className="mt-5">
        <ActionForm action={saveScoring} submitLabel="Save settings">
          <div className="grid gap-3 sm:grid-cols-2">
            {DOMAINS.map((d) => (
              <div key={d.key}>
                <label className="label" htmlFor={`w_${d.key}`}>{d.name}</label>
                <input id={`w_${d.key}`} name={`w_${d.key}`} type="number" step="0.05" min="0.05" max="100" defaultValue={s.weights[d.key] ?? 1} className="input" />
              </div>
            ))}
          </div>
          <div>
            <label className="label" htmlFor="aggregation">Aggregation across domains</label>
            <select id="aggregation" name="aggregation" defaultValue={s.aggregation} className="input">
              <option value="geometric">Weighted geometric mean (OECD/JRC; weak domains cannot be fully compensated)</option>
              <option value="arithmetic">Weighted arithmetic mean (for sensitivity analysis)</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="version">Method version</label>
            <input id="version" name="version" defaultValue={s.version} className="input" />
          </div>
          <div>
            <label className="label" htmlFor="note">Public explanation (shown on the Framework page)</label>
            <textarea id="note" name="note" rows={3} defaultValue={s.note} className="input" />
          </div>
          <label className="flex gap-2 rounded-md border border-warn/40 bg-warn-soft p-3 text-sm">
            <input type="checkbox" name="recalc" />
            <span>Recalculate <strong>all past approved scores</strong> with these weights, so every year stays comparable.</span>
          </label>
        </ActionForm>
      </div>
    </div>
  );
}
