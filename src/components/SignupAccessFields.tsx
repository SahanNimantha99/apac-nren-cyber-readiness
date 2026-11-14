"use client";
import { useState } from "react";

type Nren = { id: string; name: string; fullName: string; country: string };
/** A request never grants access: the server always creates a pending account. */
export function SignupAccessFields({ nrens }: { nrens: Nren[] }) {
  const [role, setRole] = useState("EDITOR");
  const viewer = role === "VIEWER";
  return <fieldset className="grid gap-4 sm:grid-cols-2">
    <legend className="mb-2 mt-2 text-sm font-semibold uppercase tracking-wide text-muted">Access requested</legend>
    <div className="sm:col-span-2 space-y-2 text-sm">
      {[
        ["EDITOR", "Editor", "Fill in and update your NREN’s annual assessment."],
        ["APPROVER", "Approver", "Submit on behalf of your NREN and manage its team."],
        ["VIEWER", "Project Viewer", "View named NREN results, history and reports. No editing, assessment approval or administration."],
      ].map(([value, title, description]) => <label className="flex gap-2" key={value}>
        <input type="radio" name="role" value={value} checked={role === value} onChange={() => setRole(value)} />
        <span><strong>{title}</strong>: {description}</span>
      </label>)}
    </div>
    {viewer ? <div className="sm:col-span-2">
      <label htmlFor="organization" className="label">Organisation</label>
      <input id="organization" name="organization" required minLength={2} maxLength={200} autoComplete="organization" className="input" />
      <p className="mt-1 text-xs text-muted">Project Viewer access is exclusively for authorized APNIC Foundation personnel, with read-only access to named NREN results.</p>
    </div> : <>
      <div className="sm:col-span-2">
        <label htmlFor="nrenId" className="label">NREN</label>
        <select id="nrenId" name="nrenId" required className="input" defaultValue="">
          <option value="" disabled>Choose your NREN…</option>
          {nrens.map(n => <option key={n.id} value={n.id}>{n.name} – {n.fullName} ({n.country})</option>)}
          <option value="NEW">My NREN is not listed (new participant)</option>
        </select>
      </div>
      <div><label htmlFor="newNrenName" className="label">If not listed: NREN name</label><input id="newNrenName" name="newNrenName" className="input" /></div>
      <div><label htmlFor="newNrenCountry" className="label">If not listed: country</label><input id="newNrenCountry" name="newNrenCountry" className="input" /></div>
    </>}
    <div className="sm:col-span-2">
      <label htmlFor="note" className="label">{viewer ? "Reason for requesting access" : "Note to the project team (optional)"}</label>
      <textarea id="note" name="note" rows={2} required={viewer} maxLength={1000} className="input" />
    </div>
  </fieldset>;
}
