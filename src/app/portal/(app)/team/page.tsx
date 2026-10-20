import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { db } from "@/lib/db";
import { requireNrenUser } from "@/lib/session";
import { inviteEditor, setMemberStatus } from "../../actions/nren";
import { HelpTip } from "@/components/help";

export const metadata = { title: "Team" };

export default async function Team() {
  const me = await requireNrenUser();
  if (me.role !== "APPROVER") redirect("/portal");
  const members = await db.user.findMany({ where: { nrenId: me.nren.id }, orderBy: [{ status: "asc" }, { name: "asc" }] });

  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="h1">Team</h1>
      <HelpTip topic="team" />
      <div className="card overflow-x-auto">
        <table className="table min-w-[560px]">
          <thead>
            <tr><th>Name</th><th>Role</th><th>Status</th><th>Last sign-in</th><th /></tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.id}>
                <td>{m.name}<span className="block text-xs text-muted">{m.email}</span></td>
                <td className="capitalize">{m.role.toLowerCase()}</td>
                <td className="capitalize">{m.status.toLowerCase()}</td>
                <td className="text-sm text-muted">{m.lastLoginAt?.toLocaleDateString("en-GB") ?? "Never"}</td>
                <td className="text-right">
                  {m.id !== me.id && m.status !== "PENDING" && (
                    <form action={setMemberStatus}>
                      <input type="hidden" name="id" value={m.id} />
                      <input type="hidden" name="status" value={m.status === "ACTIVE" ? "DISABLED" : "ACTIVE"} />
                      <button className="text-sm text-brand hover:underline">{m.status === "ACTIVE" ? "Remove access" : "Restore access"}</button>
                    </form>
                  )}
                  {m.status === "PENDING" && <span className="text-xs text-muted">Awaiting project team</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card max-w-lg">
        <h2 className="h2">Invite a team member</h2>
        <p className="mt-1 text-sm text-muted">They receive an email to set a password, then set up two-factor authentication.</p>
        <div className="mt-4">
          <ActionForm action={inviteEditor} submitLabel="Send invitation">
            <div>
              <label htmlFor="name" className="label">Name</label>
              <input id="name" name="name" required className="input" />
            </div>
            <div>
              <label htmlFor="email" className="label">Email</label>
              <input id="email" name="email" type="email" required className="input" />
            </div>
            <div>
              <label htmlFor="role" className="label">Role</label>
              <select id="role" name="role" className="input">
                <option value="EDITOR">Editor</option>
                <option value="APPROVER">Approver</option>
              </select>
            </div>
          </ActionForm>
        </div>
      </div>
    </div>
  );
}
