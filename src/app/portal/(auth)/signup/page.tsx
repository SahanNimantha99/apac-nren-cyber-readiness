import Link from "next/link";
import { SignupAccessFields } from "@/components/SignupAccessFields";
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
        For NREN staff and project stakeholders requesting read-only access. The project team checks every request before the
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

          <SignupAccessFields nrens={nrens.map(({ id, name, fullName, country }) => ({ id, name, fullName, country }))} />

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
            <span>I confirm these details are accurate and I am authorised by my organisation to request this access.</span>
          </label>
        </ActionForm>
      </div>
      <p className="mt-4 text-center text-sm">
        Already have an account? <Link href="/portal/login" className="text-brand hover:underline">Sign in</Link>
      </p>
    </div>
  );
}
