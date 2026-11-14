import "server-only";
import type { Mail } from "./mail";

// Every email the system sends, in one place so wording can be edited easily.

const site = () => process.env.SITE_URL ?? "http://localhost:3000";
const PROJECT = "APAC NREN Cybersecurity Readiness Benchmark";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Builds a plain-text and a simple, accessible HTML version from the same parts. */
function compose(subject: string, paragraphs: string[], action?: { label: string; url: string }): Mail {
  const text = [...paragraphs, ...(action ? [`${action.label}: ${action.url}`] : []), "", `— ${PROJECT}`].join("\n\n");
  const html = `<!doctype html><html><body style="margin:0;background:#f4f7fa;font-family:system-ui,Segoe UI,Roboto,sans-serif;color:#0f1d2e">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" style="max-width:560px;background:#fff;border:1px solid #d9e1ea;border-radius:8px">
<tr><td style="background:#0b5c7a;color:#fff;padding:16px 24px;font-weight:700;border-radius:8px 8px 0 0">${PROJECT}</td></tr>
<tr><td style="padding:24px;font-size:15px;line-height:1.6">
${paragraphs.map((p) => `<p style="margin:0 0 16px">${esc(p).replace(/\n/g, "<br>")}</p>`).join("")}
${action ? `<p style="margin:24px 0"><a href="${esc(action.url)}" style="background:#0b5c7a;color:#fff;text-decoration:none;padding:10px 18px;border-radius:6px;font-weight:600;display:inline-block">${esc(action.label)}</a></p>` : ""}
</td></tr></table>
<p style="font-size:12px;color:#4b5b6e;margin-top:16px">An ISIF Asia Fellowship project supported by the APNIC Foundation.</p>
</td></tr></table></body></html>`;
  return { subject, text, html };
}

export const emails = {
  signupReceived: (name: string, role?: string) =>
    compose("We received your portal access request", [
      `Dear ${name},`,
      role === "VIEWER" ? "Thank you for requesting Project Viewer access. The project team will review your request for read-only results, history and reports." : "Thank you for requesting access to the NREN portal. The project team will check your request and link your account to your NREN.",
      "You will receive another email when your account is approved. Until then you cannot sign in.",
    ]),

  newSignupForAdmin: (p: { name: string; email: string; jobTitle: string; nren: string; role: string }) =>
    compose(
      `New portal sign-up awaiting approval: ${p.nren}`,
      [`${p.name} (${p.email}) has requested ${p.role.toLowerCase()} access.`, `${p.role === "VIEWER" ? "Organisation" : "NREN"}: ${p.nren}\nJob role: ${p.jobTitle}`, "Please approve or reject the request."],
      { label: "Review sign-ups", url: `${site()}/portal/admin/users` },
    ),

  accountApproved: (name: string, nren: string) =>
    compose(
      "Your NREN portal account is approved",
      [`Dear ${name},`, `Your account for ${nren} has been approved. You can now sign in. At your first sign-in you will set up two-factor authentication with an authenticator app.`],
      { label: "Sign in", url: `${site()}/portal/login` },
    ),

  accountRejected: (name: string, reason?: string) =>
    compose("Your NREN portal access request", [
      `Dear ${name},`,
      "Unfortunately your request for portal access could not be approved.",
      ...(reason ? [`Reason: ${reason}`] : []),
      "If you think this is a mistake, please contact the project team.",
    ]),

  invitation: (name: string, invitedBy: string, nren: string, role: string, token: string) =>
    compose(
      `You have been invited to the ${nren} NREN portal`,
      [`Dear ${name},`, `${invitedBy} has invited you to the portal as ${role.toLowerCase()} for ${nren}.`, "Choose your password using the link below. It is valid for 7 days."],
      { label: "Set your password", url: `${site()}/portal/reset?token=${token}` },
    ),

  passwordReset: (token: string, hours: number) =>
    compose(
      "Reset your portal password",
      ["We received a request to reset your password. If you did not ask for this, you can ignore this email.", `The link is valid for ${hours} hour${hours === 1 ? "" : "s"}.`],
      { label: "Choose a new password", url: `${site()}/portal/reset?token=${token}` },
    ),

  roundOpened: (year: number, deadline: Date | null) =>
    compose(
      `The ${year} cybersecurity readiness assessment is open`,
      [
        `The ${year} assessment round is now open.`,
        "Last year's answers are already filled in. Please update anything that has improved or changed, add evidence for each improvement, and ask your approver to submit.",
        ...(deadline ? [`Deadline: ${deadline.toDateString()}`] : []),
      ],
      { label: "Start the assessment", url: `${site()}/portal/assessment` },
    ),

  roundReminder: (year: number, deadline: Date | null) =>
    compose(
      `Reminder: ${year} readiness assessment`,
      [`Your NREN has not submitted its ${year} update yet.`, ...(deadline ? [`Deadline: ${deadline.toDateString()}`] : [])],
      { label: "Continue the assessment", url: `${site()}/portal/assessment` },
    ),

  readyForApprover: (editor: string, year: number) =>
    compose(
      `${year} assessment ready for your approval`,
      [`${editor} has finished your NREN's ${year} update. Please review it and submit it to the project team.`],
      { label: "Review and submit", url: `${site()}/portal/assessment` },
    ),

  submittedForAdmin: (nren: string, year: number, submissionId: string) =>
    compose(
      `${nren} submitted its ${year} update`,
      [`${nren} has submitted its ${year} readiness assessment for review.`],
      { label: "Review submission", url: `${site()}/portal/admin/review/${submissionId}` },
    ),

  submissionApproved: (year: number, overall: number, isPublic: boolean, note?: string | null) =>
    compose(
      `Your ${year} update was approved`,
      [
        `The project team has approved your ${year} update. Your new Readiness Index is ${overall.toFixed(0)}/100.`,
        isPublic ? "Your public scorecard has been updated." : "It will appear on the public site when the project team publishes this year's results.",
        ...(note ? [`Reviewer note: ${note}`] : []),
      ],
      { label: "View your dashboard", url: `${site()}/portal` },
    ),

  submissionReturned: (year: number, note: string) =>
    compose(
      `Your ${year} update needs changes`,
      [`The project team has returned your ${year} update with these comments:`, note, "Please update your answers and resubmit."],
      { label: "Update the assessment", url: `${site()}/portal/assessment` },
    ),

  resultsPublished: (year: number) =>
    compose(
      `The ${year} benchmark results are published`,
      [
        `The ${year} APAC NREN Cybersecurity Readiness Benchmark results are now on the public website.`,
        "Each NREN appears by name or anonymously, as chosen by its approver. Your full results, recommendations and benchmark badge are in the portal.",
      ],
      { label: "See the results", url: `${site()}/results` },
    ),
};
