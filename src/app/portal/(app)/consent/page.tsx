import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { requireNrenUser } from "@/lib/session";
import { setConsent } from "../../actions/nren";
import { HelpTip } from "@/components/help";

export const metadata = { title: "Publication consent" };

export default async function Consent() {
  const me = await requireNrenUser();
  if (me.role !== "APPROVER") redirect("/portal");
  const options = [
    { value: "NAMED", title: "Publish by name", text: `Show “${me.nren.name}” and its country on the results pages and scorecard.` },
    { value: "ANONYMISED", title: "Publish anonymised", text: `Show the scores as “${me.nren.anonLabel}”, with no name or country.` },
    { value: "HIDDEN", title: "Do not publish", text: "Leave our scores off the public site. They still count towards private project analysis." },
  ];
  return (
    <div className="card max-w-2xl">
      <h1 className="h2">How may we publish your results?</h1>
      <div className="mt-3"><HelpTip topic="consent" /></div>
      <p className="mt-1 text-sm text-muted">
        Only scores and summaries are ever published. Your detailed answers and evidence stay visible only to your NREN
        and the project team.
      </p>
      <div className="mt-5">
        <ActionForm action={setConsent} submitLabel="Save choice">
          {options.map((o) => (
            <label key={o.value} className="flex cursor-pointer gap-3 rounded-md border border-line p-3 has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
              <input type="radio" name="consent" value={o.value} defaultChecked={me.nren.consent === o.value} className="mt-1" />
              <span>
                <strong>{o.title}</strong>
                <span className="block text-sm text-muted">{o.text}</span>
              </span>
            </label>
          ))}
        </ActionForm>
      </div>
    </div>
  );
}
