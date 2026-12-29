"use server";
import { requireUser } from "@/lib/session";
import { db } from "@/lib/db";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
export async function editConversation(form: FormData) {
  const user = await requireUser(),
    id = String(form.get("id") || ""),
    action = form.get("intent");
  if (action === "deleteAll" && form.get("confirm") === "yes")
    await db.aiConversation.deleteMany({ where: { ownerId: user.id } });
  else if (action === "delete" && id && form.get("confirm") === "yes")
    await db.aiConversation.deleteMany({ where: { ownerId: user.id, id } });
  else if (action === "rename" && id) {
    const title = String(form.get("title") || "")
      .trim()
      .slice(0, 100);
    if (title)
      await db.aiConversation.updateMany({
        where: { id, ownerId: user.id },
        data: { title },
      });
    revalidatePath("/portal/assistant");
    redirect("/portal/assistant?id=" + encodeURIComponent(id));
  } else throw new Error("Confirm the selected conversation action.");
  revalidatePath("/portal/assistant");
  redirect("/portal/assistant");
}
