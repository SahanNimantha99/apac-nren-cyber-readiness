import Link from "next/link";
import { ActionForm } from "@/components/ActionForm";
import { db } from "@/lib/db";
import { signup } from "../../actions/auth";

export const metadata = { title: "Request portal access" };

export default async function Signup() {
  const nrens = await db.nren.findMany({ where: { active: true }, orderBy: { name: "asc" } });
  return (
    <div className="card w-full max-w-2xl">
      <h1 className="h2">Request NREN portal access</h1>
      <p className="mt-1 text-sm text-muted">
        For staff of National Research and Education Networks. The project team checks every request before the
        account is activated, and you will receive an email when it is approved.{" "}
        <Link href="/guide" className="text-brand hover:underline">How the portal works</Link>
      </p>
      <div className="mt-6">
        <ActionForm action={signup} submitLabel="Submit request">
          <fieldset className="grid gap-4 sm:grid-cols-2">
            <legend className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">About you</legend>
            <div>
              <label htmlFor="name" className="label">Full name</label>
              <input id="name" name="name" required autoComplete="name" className="input" />
            </div>
            <div>
              <label htmlFor="email" className="label">Work email</label>
              <input id="email" name="email" type="email" required autoComplete="email" className="input" />
            </div>
            <div>
              <label htmlFor="jobTitle" className="label">Job title</label>
              <input id="jobTitle" name="jobTitle" required placeholder="e.g. Security Lead" className="input" />
            </div>
            <div>
              <label htmlFor="phone" className="label">Phone (optional)</label>
              <input id="phone" name="phone" type="tel" autoComplete="tel" className="input" />
            </div>
          </fieldset>

          <fieldset className="grid gap-4 sm:grid-cols-2">
            <legend className="mb-2 mt-2 text-sm font-semibold uppercase tracking-wide text-muted">Your NREN</legend>
            <div className="sm:col-span-2">
              <label htmlFor="nrenId" className="label">NREN</label>
              <select id="nrenId" name="nrenId" required className="input" defaultValue="">
                <option value="" disabled>Choose your NREN…</option>
                {nrens.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.name} – {n.fullName} ({n.country})
                  </option>
                ))}
                <option value="NEW">My NREN is not listed (new participant)</option>
              </select>
            </div>
            <div>
              <label htmlFor="newNrenName" className="label">If not listed: NREN name</label>
              <input id="newNrenName" name="newNrenName" className="input" />
            </div>
            <div>
              <label htmlFor="newNrenCountry" className="label">If not listed: country</label>
              <input id="newNrenCountry" name="newNrenCountry" className="input" />
            </div>
            <div className="sm:col-span-2">
              <span className="label">Access requested</span>
              <div className="space-y-2 text-sm">
                <label className="flex gap-2">
                  <input type="radio" name="role" value="EDITOR" defaultChecked />
                  <span><strong>Editor</strong>: fill in and update the annual assessment.</span>
                </label>
                <label className="flex gap-2">
                  <input type="radio" name="role" value="APPROVER" />
                  <span><strong>Approver</strong>: senior staff (CTO/director) who submits on behalf of the NREN and manages editors.</span>
                </label>
              </div>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="note" className="label">Note to the project team (optional)</label>
              <textarea id="note" name="note" rows={2} className="input" />
            </div>
          </fieldset>

          <fieldset className="grid gap-4 sm:grid-cols-2">
            <legend className="mb-2 mt-2 text-sm font-semibold uppercase tracking-wide text-muted">Password</legend>
            <div>
              <label htmlFor="password" className="label">Password</label>
              <input id="password" name="password" type="password" required minLength={12} autoComplete="new-password" className="input" />
              <p className="mt-1 text-xs text-muted">At least 12 characters, with a letter and a number.</p>
            </div>
            <div>
              <label htmlFor="confirm" className="label">Confirm password</label>
              <input id="confirm" name="confirm" type="password" required autoComplete="new-password" className="input" />
            </div>
          </fieldset>

          <label className="flex gap-2 text-sm">
            <input type="checkbox" name="consent" required />
            <span>I confirm I am authorised by my NREN to provide cybersecurity information for this benchmark.</span>
          </label>
        </ActionForm>
      </div>
      <p className="mt-4 text-center text-sm">
        Already have an account? <Link href="/portal/login" className="text-brand hover:underline">Sign in</Link>
      </p>
    </div>
  );
}
