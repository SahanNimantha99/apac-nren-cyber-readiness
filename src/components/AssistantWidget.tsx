"use client";
import { useState, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { Bot, Minus, X, ExternalLink } from "lucide-react";
import { Chat, type Exchange } from "@/app/portal/(app)/assistant/Chat";
type State = {
  enabled: boolean;
  widget: boolean;
  member: boolean;
  max: number;
  days: number;
  id?: string;
  messages?: Exchange[];
};
export function AssistantSurface({
  full = false,
  requested,
}: {
  full?: boolean;
  requested?: string;
}) {
  const path = usePathname(),
    [state, setState] = useState<State>(),
    [open, setOpen] = useState(full),
    [loaded, setLoaded] = useState(full),
    [dismissed, setDismissed] = useState(true),
    [fresh, newChat] = useState(false),
    [version, refresh] = useState(0),
    [failure, setFailure] = useState(false),
    [visiblePath, setVisiblePath] = useState(""),
    [target, setTarget] = useState(requested),
    [chatKey, resetChat] = useState(0);
  const id = useRef(requested),
    panel = useRef<HTMLElement>(null),
    launcher = useRef<HTMLButtonElement>(null);
  const skip =
    !full &&
    (path === "/assistant" ||
      path.startsWith("/portal/assistant") ||
      path.startsWith("/registry-checker"));
  useEffect(() => {
    try {
      setDismissed(sessionStorage.getItem("assistant-intro") === "dismissed");
    } catch {}
  }, []);
  useEffect(() => {
    if (!open || full) return;
    panel.current?.focus();
  }, [open, full]);
  useEffect(() => {
    if (skip) return;
    const ac = new AbortController();
    setFailure(false);
    const query =
      loaded && !fresh
        ? "?chat=1" +
          (id.current ? "&id=" + encodeURIComponent(id.current) : "")
        : "";
    fetch("/api/assistant" + query, { cache: "no-store", signal: ac.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const result: State = await r.json();
        if (!ac.signal.aborted) {
          id.current = result.id;
          setTarget(result.id);
          setState(result);
          setVisiblePath(path);
        }
      })
      .catch(() => {
        if (!ac.signal.aborted) setFailure(true);
      });
    return () => ac.abort();
  }, [loaded, fresh, version, skip, path]);
  if (skip || (!full && (!state?.widget || visiblePath !== path))) return null;
  function dismiss() {
    setDismissed(true);
    try {
      sessionStorage.setItem("assistant-intro", "dismissed");
    } catch {}
  }
  function minimize() {
    setOpen(false);
    launcher.current?.focus();
  }
  const link =
    (state?.member ? "/portal/assistant" : "/assistant") +
    (target ? "?id=" + target : "");
  const content = (
    <>
      <header className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">Cybersecurity AI assistant</h2>
        <div className="flex gap-3">
          {!full && (
            <>
              <a href={link} aria-label="Open full-page assistant">
                <ExternalLink size={18} />
              </a>
              <button onClick={minimize} aria-label="Minimize chat">
                <Minus size={18} />
              </button>
              <button
                onClick={() => {
                  minimize();
                  setLoaded(false);
                  newChat(false);
                  id.current = undefined;
                }}
                aria-label="Close chat"
              >
                <X size={18} />
              </button>
            </>
          )}
        </div>
      </header>
      {failure ? (
        <div role="status">
          Could not load the conversation.{" "}
          <button className="text-brand" onClick={() => refresh((n) => n + 1)}>
            Retry
          </button>{" "}
          ·{" "}
          <button
            className="text-brand"
            onClick={() => {
              id.current = undefined;
              setTarget(undefined);
              resetChat((n) => n + 1);
              newChat(true);
              refresh((n) => n + 1);
              if (full) window.history.replaceState(null, "", "/assistant");
            }}
          >
            Start a new conversation
          </button>
        </div>
      ) : !state ? (
        <p>Loading assistant…</p>
      ) : !state.enabled ? (
        <p>The assistant is currently unavailable.</p>
      ) : (
        <>
          <p className="text-xs text-muted">
            Groq processes questions and relevant context. Keep confidential
            details out of chat. History expires after {state.days} days of
            inactivity.
            {!state.member &&
              " Access also ends when your guest session expires."}
          </p>
          <button
            className="text-sm text-brand"
            onClick={() => {
              id.current = undefined;
              setState({ ...state, id: undefined, messages: [] });
              setTarget(undefined);
              resetChat((n) => n + 1);
              newChat(true);
              if (full) window.history.replaceState(null, "", "/assistant");
            }}
          >
            New conversation
          </button>
          {(state.messages || fresh) && (
            <Chat
              key={chatKey}
              id={state.id}
              initial={state.messages || []}
              max={state.max}
              enabled
              onStarted={(value) => {
                id.current = value;
                setTarget(value);
              }}
              onSaved={(value) => {
                id.current = value;
                newChat(false);
                refresh((n) => n + 1);
                if (full) window.history.replaceState(null, "", "?id=" + value);
              }}
            />
          )}
        </>
      )}
    </>
  );
  if (full)
    return (
      <section className="container-page max-w-3xl space-y-4 py-8">
        {content}
      </section>
    );
  return (
    <aside className="fixed bottom-[max(.75rem,env(safe-area-inset-bottom))] right-[max(.75rem,env(safe-area-inset-right))] z-40 flex max-w-[calc(100vw-1.5rem)] flex-col items-end gap-2 print:hidden">
      {loaded && (
        <section
          ref={panel}
          tabIndex={-1}
          role="dialog"
          aria-label="Cybersecurity assistant chat"
          hidden={!open}
          onKeyDown={(e) => {
            if (e.key === "Escape") minimize();
          }}
          className="card w-[min(26rem,calc(100vw-1.5rem))] max-h-[min(70dvh,40rem)] overflow-y-auto space-y-3"
        >
          {content}
        </section>
      )}
      {!dismissed && !open && (
        <div className="rounded-lg border border-line bg-paper px-3 py-2 text-sm">
          Need cybersecurity guidance?{" "}
          <button
            className="text-brand"
            onClick={() => {
              dismiss();
              setLoaded(true);
              setOpen(true);
            }}
          >
            Ask the assistant
          </button>{" "}
          <button onClick={dismiss} aria-label="Dismiss introduction">
            ×
          </button>
        </div>
      )}
      <button
        ref={launcher}
        aria-label="Toggle cybersecurity assistant"
        aria-expanded={open}
        className="assistant-launch grid size-12 place-items-center rounded-full bg-brand text-brand-ink shadow-card"
        onClick={() => {
          dismiss();
          setLoaded(true);
          setOpen(!open);
        }}
      >
        <Bot />
      </button>
    </aside>
  );
}
