import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/session";
import { db } from "@/lib/db";
import { profiles } from "@/lib/assistant/policy";
import type { Source } from "@/lib/assistant/admission";
import { Chat } from "./Chat";
import { editConversation } from "./actions";
export default async function Assistant({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const user = await requireUser(),
    q = await searchParams,
    s = await db.aiSettings.findUniqueOrThrow({ where: { id: 1 } });
  const own = {
    ownerId: user.id,
    updatedAt: { gte: new Date(Date.now() - 86400000 * s.retentionDays) },
  };
  const number = (x?: string) =>
    Math.max(1, Math.min(100000, parseInt(x || "1") || 1));
  const page = number(q.page),
    part = number(q.part);
  const [list, chat] = await Promise.all([
    db.aiConversation.findMany({
      where: own,
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      skip: (page - 1) * 15,
      take: 16,
      select: { id: true, title: true },
    }),
    q.id
      ? db.aiConversation.findFirst({
          where: { ...own, id: q.id },
          include: {
            messages: {
              orderBy: [{ createdAt: "desc" }, { id: "asc" }],
              skip: (part - 1) * 25,
              take: 26,
            },
          },
        })
      : null,
  ]);
  if (q.id && !chat) notFound();
  const mode = s.mode === "PAID" ? "PAID" : "FREE",
    enabled =
      s.enabled &&
      !user.aiBlocked &&
      Boolean(mode === "FREE" ? s.freeKey : s.paidKey);
  const url = (p: number, b: number) =>
    "?page=" + p + "&part=" + b + (chat ? "&id=" + chat.id : "");
  return (
    <div className="space-y-5">
      <header>
        <h1 className="h1">Cybersecurity AI assistant</h1>
        <p className="mt-2 text-muted">
          Ask about the toolkit and defensive cybersecurity. Check important
          guidance against the linked sources.
        </p>
      </header>
      <p className="rounded-lg border border-line p-3 text-sm">
        Questions, recent context and public excerpts go to Groq. Keep
        passwords, keys, private network details and confidential information
        out of chat. Secret detection is incomplete. Private chats expire after{" "}
        {s.retentionDays} inactive days.
      </p>
      <div className="grid items-start gap-5 lg:grid-cols-[14rem_minmax(0,1fr)]">
        <aside className="card space-y-3 p-4">
          <Link className="btn-ghost" href="/portal/assistant">
            New conversation
          </Link>
          <h2 className="font-semibold">History</h2>
          {list.slice(0, 15).map((c) => (
            <Link
              className="block truncate text-sm text-brand"
              aria-current={c.id === q.id ? "page" : undefined}
              key={c.id}
              href={"?id=" + c.id}
            >
              {c.title}
            </Link>
          ))}
          {!list.length && (
            <p className="text-sm text-muted">No conversations yet.</p>
          )}
          <nav className="flex gap-3">
            {page > 1 && <Link href={url(page - 1, part)}>Previous</Link>}
            {list.length > 15 && <Link href={url(page + 1, part)}>Next</Link>}
          </nav>
          {!!list.length && (
            <details>
              <summary>Manage history</summary>
              <form action={editConversation}>
                <label className="block">
                  <input type="checkbox" required name="confirm" value="yes" />{" "}
                  Delete all my conversations
                </label>
                <input type="hidden" name="intent" value="deleteAll" />
                <button className="btn-ghost">Confirm deletion</button>
              </form>
            </details>
          )}
        </aside>
        <div className="min-w-0 space-y-3">
          {chat && (
            <details>
              <summary className="cursor-pointer break-words font-semibold">
                {chat.title}
              </summary>
              <form
                className="flex flex-wrap gap-2 py-2"
                action={editConversation}
              >
                <input type="hidden" name="id" value={chat.id} />
                <input
                  className="input"
                  aria-label="Conversation title"
                  name="title"
                  maxLength={100}
                  defaultValue={chat.title}
                />
                <input type="hidden" name="intent" value="rename" />
                <button>Rename</button>
              </form>
              <form action={editConversation}>
                <input type="hidden" name="id" value={chat.id} />
                <label>
                  <input type="checkbox" required name="confirm" value="yes" />{" "}
                  Confirm deletion
                </label>{" "}
                <input type="hidden" name="intent" value="delete" />
                <button className="btn-ghost">Delete conversation</button>
              </form>
            </details>
          )}
          {chat && (
            <nav className="flex gap-4">
              {chat.messages.length > 25 && (
                <Link href={url(page, part + 1)}>Older messages</Link>
              )}
              {part > 1 && (
                <Link href={url(page, part - 1)}>Newer messages</Link>
              )}
            </nav>
          )}
          <Chat
            key={(chat?.id || "new") + ":" + part}
            id={chat?.id}
            enabled={enabled}
            max={profiles(s.profiles)[mode].chars}
            initial={
              chat?.messages
                .slice(0, 25)
                .reverse()
                .map((m) => ({ ...m, sources: m.sources as Source[] })) || []
            }
          />
        </div>
      </div>
    </div>
  );
}
