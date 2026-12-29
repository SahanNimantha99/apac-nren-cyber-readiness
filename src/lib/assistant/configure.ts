import { db } from "../db";
import { lockedSettings } from "./admission";
import { models, keys, profiles, readProfile, type Mode } from "./policy";

export async function configure(
  adminId: string,
  form: FormData,
  seal: (s: string) => string,
) {
  return db.$transaction(async (tx) => {
    const admin = await tx.user.findFirst({
      where: { id: adminId, role: "ADMIN", status: "ACTIVE" },
      select: { id: true },
    });
    if (!admin) throw Error("Administrator access required.");
    const s = await lockedSettings(tx);
    if (String(s.revision) !== form.get("revision"))
      throw Error("Settings changed. Reload and review the current values.");
    const mode = form.get("profile");
    if (mode !== "FREE" && mode !== "PAID")
      throw Error("Invalid operating mode.");
    const values = profiles(s.profiles);
    const p = readProfile({
      model: form.get("model"),
      ...Object.fromEntries(keys.map((k) => [k, Number(form.get(k))])),
    });
    values[mode] = p;
    const retentionDays = Number(form.get("retentionDays"));
    if (
      !Number.isInteger(retentionDays) ||
      retentionDays < 1 ||
      retentionDays > 365
    )
      throw Error("Choose 1–365 retention days.");
    const intent = form.get("intent");
    if (intent !== "save" && intent !== "activate" && intent !== "disable")
      throw Error("Choose an explicit action.");
    const raw = String(form.get("key") || "").trim();
    const keyField = mode === "FREE" ? "freeKey" : "paidKey",
      other = mode === "FREE" ? s.paidKey : s.freeKey;
    const reuse = form.get("reuse") === "yes";
    if (raw && !/^gsk_[A-Za-z0-9_-]{16,200}$/.test(raw))
      throw Error("Enter a valid Groq API key.");
    if (reuse && (raw || !other))
      throw Error("Select an existing credential or enter a replacement key.");
    const stored = raw ? seal(raw) : reuse ? other : s[keyField];
    const activate = intent === "activate",
      active = activate ? mode : (s.mode as Mode);
    const enabled = intent === "disable" ? false : activate || s.enabled;
    const attest = form.get("verified") === "yes";
    if ((raw || reuse || activate) && !attest)
      throw Error(
        "Confirm the organization tier, account limits, privacy approval and prices.",
      );
    let budgetCents = s.budgetCents,
      approvedAt = s.approvedAt,
      approvedBy = s.approvedBy;
    if (
      mode === "PAID" &&
      intent === "save" &&
      Number(form.get("budget") || 0) !== s.budgetCents / 100 &&
      form.get("approve") !== "yes"
    )
      throw Error("Approve the revised monthly budget before saving.");
    const paidChange =
      mode === "PAID" && (activate || (active === "PAID" && enabled));
    if (
      paidChange ||
      (mode === "PAID" && intent === "save" && form.get("approve") === "yes")
    ) {
      const usd = String(form.get("budget") || "");
      if (
        !/^\d{1,6}(\.\d{1,2})?$/.test(usd) ||
        Number(usd) <= 0 ||
        form.get("approve") !== "yes" ||
        !attest
      )
        throw Error(
          "Explicitly approve a positive monthly USD budget and verify the Developer organization.",
        );
      budgetCents = Math.round(Number(usd) * 100);
      approvedAt = new Date();
      approvedBy = adminId;
    }
    if (activate && (!stored || !models.includes(p.model)))
      throw Error("Set a verified key before activation.");
    if (activate && !(await tx.aiDocument.count()))
      throw Error("Index the public toolkit before activation.");
    await tx.aiSettings.update({
      where: { id: 1 },
      data: {
        profiles: values,
        mode: active,
        enabled,
        [keyField]: stored,
        retentionDays,
        budgetCents,
        approvedAt,
        approvedBy,
        revision: { increment: 1 },
      },
    });
    await tx.auditLog.create({
      data: {
        userId: adminId,
        action: "AI_SETTINGS",
        target: mode,
        detail: JSON.stringify({
          intent,
          active,
          enabled,
          profile: p,
          budgetCents,
          retentionDays,
          paidApproval: paidChange,
          credentialUpdated: !!raw || reuse,
        }),
      },
    });
  });
}
