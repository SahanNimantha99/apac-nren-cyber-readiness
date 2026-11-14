import { ActionForm } from "@/components/ActionForm";
import { db } from "@/lib/db";
import { approveSignup, createUser, rejectSignup, updateUser } from "../../../actions/admin";
import { HelpTip } from "@/components/help";

export const metadata = { title: "Sign-ups & users" };

export default async function Users() {
  const [pending, users, nrens] = await Promise.all([
    db.user.findMany({ where: { status: "PENDING" }, include: { nren: true }, orderBy: { createdAt: "asc" } }),
    db.user.findMany({ where: { status: { not: "PENDING" } }, include: { nren: true }, orderBy: [{ nren: { name: "asc" } }, { name: "asc" }] }),
    db.nren.findMany({ orderBy: { name: "asc" } }),
  ]);

  return (
    <div className="space-y-8">
      <h1 className="h1">Sign-ups &amp; users</h1>
      <HelpTip topic="admin-users" />
      <p className="text-sm text-muted">Project Viewer access is exclusively for authorized APNIC Foundation personnel. Viewers have read-only access to named NREN results.</p>

      <section>
        <h2 className="h2">Awaiting approval ({pending.length})</h2>
        {pending.length === 0 && <p className="mt-2 text-muted">No pending sign-ups.</p>}
        <ul className="mt-4 space-y-4">
          {pending.map((u) => (
            <li key={u.id} className="card border-accent">
              <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                  <dt className="text-muted">Name</dt><dd className="font-semibold">{u.name}</dd>
                  <dt className="text-muted">Email</dt><dd>{u.email}</dd>
                  <dt className="text-muted">Job title</dt><dd>{u.jobTitle}</dd>
                  {u.phone && (<><dt className="text-muted">Phone</dt><dd>{u.phone}</dd></>)}
                  <dt className="text-muted">{u.role === "VIEWER" ? "Organisation" : "NREN"}</dt><dd>{u.role === "VIEWER" ? u.requestedNren : u.nren ? `${u.nren.name} (${u.nren.country})` : <strong className="text-accent">New: {u.requestedNren}</strong>}</dd>
                  <dt className="text-muted">Requested</dt><dd className="capitalize">{u.role.toLowerCase()}</dd>
                  <dt className="text-muted">Signed up</dt><dd>{u.createdAt.toLocaleString("en-GB")}</dd>
                  {u.signupNote && (<><dt className="text-muted">Note</dt><dd>{u.signupNote}</dd></>)}
                </dl>
                <div className="space-y-3">
                  <form action={approveSignup} className="grid gap-2 sm:grid-cols-2">
                    <input type="hidden" name="userId" value={u.id} />
                    <div className="sm:col-span-2">
                      <label className="label" htmlFor={`nren-${u.id}`}>Link to NREN</label>
                      <select id={`nren-${u.id}`} name="nrenId" defaultValue={u.role === "VIEWER" ? "" : u.nrenId ?? "NEW"} className="input">
                        <option value="">Not needed for Project Viewer</option>
                        {nrens.map((n) => <option key={n.id} value={n.id}>{n.name} ({n.country})</option>)}
                        <option value="NEW">+ Create new NREN</option>
                      </select>
                    </div>
                    {!u.nren && u.role !== "VIEWER" && (
                      <>
                        <input name="newName" placeholder="New NREN short name" className="input" defaultValue={u.requestedNren?.replace(/\s*\(.*\)$/, "")} />
                        <input name="newCountry" placeholder="Country" className="input" defaultValue={u.requestedNren?.match(/\((.*)\)$/)?.[1]} />
                        <input name="newFullName" placeholder="Full name (optional)" className="input sm:col-span-2" />
                      </>
                    )}
                    <select name="role" defaultValue={u.role} className="input" aria-label="Role">
                      <option value="EDITOR">Editor</option>
                      <option value="APPROVER">Approver</option>
                      <option value="VIEWER">Project Viewer (read only)</option>
                    </select>
                    <button className="btn-primary">Approve</button>
                  </form>
                  <form action={rejectSignup} className="flex gap-2">
                    <input type="hidden" name="userId" value={u.id} />
                    <input name="reason" placeholder="Reason (optional, emailed)" className="input" aria-label="Rejection reason" />
                    <button className="btn-danger">Reject</button>
                  </form>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="card overflow-x-auto">
        <h2 className="h2">All users</h2>
        <table className="table mt-4 min-w-[900px]">
          <thead>
            <tr><th>User</th><th>NREN</th><th>Role</th><th>Status</th><th>MFA</th><th>Last sign-in</th><th>Actions</th></tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.name}<span className="block text-xs text-muted">{u.email}</span></td>
                <td>{u.nren?.name ?? "—"}</td>
                <td>
                  <form action={updateUser} className="flex gap-1">
                    <input type="hidden" name="userId" value={u.id} />
                    <input type="hidden" name="op" value="role" />
                    <select name="role" defaultValue={u.role} className="input py-1" aria-label={`Role for ${u.name}`}>
                      <option value="EDITOR">Editor</option>
                      <option value="APPROVER">Approver</option>
                      <option value="ADMIN">Admin</option>
                      <option value="VIEWER">Project viewer (all NRENs, read only)</option>
                    </select>
                    <button className="text-xs text-brand">Set</button>
                  </form>
                </td>
                <td className="capitalize">
                  {u.status.toLowerCase()}
                  {u.lockedUntil && u.lockedUntil > new Date() && <span className="block text-xs text-bad">locked</span>}
                </td>
                <td>{u.totpEnabled ? "✓" : "—"}</td>
                <td className="text-xs text-muted">{u.lastLoginAt?.toLocaleDateString("en-GB") ?? "Never"}</td>
                <td>
                  <div className="flex flex-wrap gap-2 text-xs">
                    {[
                      u.status === "ACTIVE" ? ["disable", "Disable"] : ["enable", "Enable / unlock"],
                      ["reset-password", "Send reset link"],
                      ["reset-mfa", "Reset MFA"],
                    ].map(([op, label]) => (
                      <form key={op} action={updateUser}>
                        <input type="hidden" name="userId" value={u.id} />
                        <input type="hidden" name="op" value={op} />
                        <button className="text-brand hover:underline">{label}</button>
                      </form>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="card max-w-xl">
        <h2 className="h2">Create an account</h2>
        <div className="mt-4">
          <ActionForm action={createUser} submitLabel="Create and email invitation">
            <input name="name" placeholder="Full name" className="input" aria-label="Full name" />
            <input name="email" type="email" required placeholder="Email" className="input" aria-label="Email" />
            <select name="role" className="input" aria-label="Role">
              <option value="EDITOR">Editor</option>
              <option value="APPROVER">Approver</option>
              <option value="ADMIN">Project admin</option>
              <option value="VIEWER">Project viewer (all NRENs, read only)</option>
            </select>
            <select name="nrenId" className="input" aria-label="NREN" defaultValue="">
              <option value="">NREN (not needed for admins or viewers)</option>
              {nrens.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
            </select>
          </ActionForm>
        </div>
      </section>
    </div>
  );
}
