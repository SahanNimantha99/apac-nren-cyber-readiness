import { ActionForm } from "@/components/ActionForm";
import { getScoringSettings } from "@/lib/scoring";
import { saveScoring } from "../../../actions/admin";

export const metadata = { title: "Scoring settings" };

export default async function Settings() {
  const s = await getScoringSettings();
  return (
    <div className="card max-w-2xl">
      <h1 className="h2">Readiness Index settings</h1>
      <p className="mt-3 text-sm text-muted">{s.note}</p>
      <p className="mt-3 text-sm">Method version: {s.version}. Level 1 gives 20/100; Level 3 gives 60/100; Level 5 gives 100/100.</p>
      <div className="mt-5">
        <ActionForm action={saveScoring} submitLabel="Recalculate approved scores">
          <input type="hidden" name="recalc" value="on" />
          <p className="rounded-md border border-warn/40 bg-warn-soft p-3 text-sm">Recalculates all approved years using the final workbook method. Run the workbook upgrade first when converting older question sets, so historical answers retain their meaning.</p>
        </ActionForm>
      </div>
    </div>
  );
}
