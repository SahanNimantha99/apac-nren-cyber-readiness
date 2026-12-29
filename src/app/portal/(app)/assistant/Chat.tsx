"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Source } from "@/lib/assistant/admission";
import { Answer } from "./Answer";
export type Exchange = {
  id: string;
  question: string;
  answer: string;
  status: string;
  sources: Source[];
};
export function Chat({
  onSaved,
  onStarted,
  initial,
  id,
  enabled,
  max,
}: {
  onStarted?: (id: string) => void;
  onSaved?: (id: string) => void;
  initial: Exchange[];
  id?: string;
  enabled: boolean;
  max: number;
}) {
  const router = useRouter(),
    [draft, setDraft] = useState(""),
    [live, setLive] = useState<Exchange | null>(null),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  const running = useRef<AbortController | null>(null),
    box = useRef<HTMLTextAreaElement>(null),
    current = useRef(id),
    alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      running.current?.abort();
    };
  }, []);
  const rows =
    live && !initial.some((x) => x.id === live.id)
      ? [...initial, live]
      : initial;
  async function send(question: string, continuation?: string) {
    if (!question.trim() || running.current || !enabled) return;
    const ac = new AbortController();
    running.current = ac;
    setBusy(true);
    setNotice("");
    const requestId = crypto.randomUUID();
    let received = false;
    setLive({
      id: requestId,
      question,
      answer: "",
      sources: [],
      status: "PENDING",
    });
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          question,
          continuation,
          id: requestId,
          conversationId: current.current,
        }),
        signal: ac.signal,
      });
      if (!res.ok || !res.body)
        throw Error(res.ok ? "Missing response." : await res.text());
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "",
        finished = false;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        let n: number;
        while ((n = buffer.indexOf("\n")) >= 0) {
          const event = JSON.parse(buffer.slice(0, n));
          buffer = buffer.slice(n + 1);
          if (event.conversationId) {
            current.current = event.conversationId;
            received = true;
            onStarted?.(event.conversationId);
            setDraft("");
            setLive((old) =>
              old ? { ...old, sources: event.sources || [] } : null,
            );
          }
          if (event.text)
            setLive((old) =>
              old ? { ...old, answer: old.answer + event.text } : null,
            );
          if (event.status) {
            setLive((old) =>
              old
                ? { ...old, status: event.status, sources: event.sources || [] }
                : null,
            );
            setNotice(event.notice || "");
            finished = true;
          }
        }
      }
      if (!finished) throw Error("The answer was interrupted.");
    } catch (e) {
      if (alive.current) {
        setNotice(
          ac.signal.aborted
            ? "Generation stopped."
            : e instanceof Error
              ? e.message
              : "Connection failed.",
        );
        if (!received) {
          setDraft(question);
          setLive(null);
        } else
          setLive((old) => (old ? { ...old, status: "INTERRUPTED" } : null));
      }
    } finally {
      running.current = null;
      if (alive.current) {
        setBusy(false);
        if (received && onSaved) {
          onSaved(current.current!);
        } else if (received) {
          if (!id)
            router.replace("/portal/assistant?id=" + current.current, {
              scroll: false,
            });
          router.refresh();
        }
      }
    }
  }
  return (
    <section className="min-w-0 space-y-4" aria-label="Conversation">
      {rows.map((m) => (
        <div className="space-y-3" key={m.id}>
          <div className="ml-auto max-w-[90%] rounded-xl bg-brand-soft p-3">
            <strong className="text-xs text-brand">You</strong>
            <p className="whitespace-pre-wrap break-words">{m.question}</p>
          </div>
          <div className="card p-4">
            <p className="mb-2 text-xs font-semibold text-muted">
              Toolkit assistant
            </p>
            <Answer text={m.answer} sources={m.sources} />
            {m.status !== "COMPLETE" && (
              <p className="text-sm text-muted">
                {m.status === "PENDING"
                  ? busy
                    ? "Generating…"
                    : "Generation pending or interrupted"
                  : m.status === "LIMIT"
                    ? "This answer reached its length limit."
                    : "Generation " + m.status.toLowerCase()}
              </p>
            )}
            <div className="mt-2 flex gap-3 text-sm text-brand">
              {m.answer && (
                <button
                  onClick={() =>
                    navigator.clipboard.writeText(m.answer).then(
                      () => setNotice("Answer copied."),
                      () => setNotice("Clipboard unavailable."),
                    )
                  }
                >
                  Copy
                </button>
              )}
              {enabled && (m.status !== "LIMIT" || m === rows.at(-1)) && (
                <button
                  disabled={busy}
                  onClick={() =>
                    m.status === "LIMIT"
                      ? send("Continue", m.id)
                      : send(m.question)
                  }
                >
                  {m.status === "LIMIT"
                    ? "Continue generating"
                    : m.status === "COMPLETE"
                      ? "Regenerate"
                      : "Retry"}
                </button>
              )}
            </div>
          </div>
        </div>
      ))}
      {!rows.length && enabled && (
        <div className="flex flex-wrap gap-2">
          {[
            "What evidence supports incident response maturity?",
            "Explain question 1.1 in the workbook.",
            "What does DNSSEC verify?",
          ].map((q) => (
            <button
              key={q}
              className="btn-ghost"
              onClick={() => {
                setDraft(q);
                box.current?.focus();
              }}
            >
              {q}
            </button>
          ))}
        </div>
      )}
      {enabled ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send(draft);
          }}
          className="card space-y-3 p-4"
        >
          <label className="block font-medium" htmlFor="question">
            Your question
          </label>
          <textarea
            id="question"
            ref={box}
            className="input w-full"
            rows={3}
            maxLength={max}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                void send(draft);
              }
            }}
          />
          {busy ? (
            <button
              type="button"
              className="btn-ghost"
              onClick={() => running.current?.abort()}
            >
              Stop generating
            </button>
          ) : (
            <button className="btn-primary" disabled={!draft.trim()}>
              Send
            </button>
          )}
        </form>
      ) : (
        <p className="card p-4">
          The assistant is currently unavailable for this account. Your saved
          conversations remain accessible.
        </p>
      )}
      <p role="status" className="text-sm">
        {notice}
      </p>
    </section>
  );
}
