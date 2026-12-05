"use client";

import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { queueHref } from "@/lib/security-news/queue-order";
import { reviewDialogAction } from "@/app/portal/actions/security-news";

type Story = { id: string; revised: number; title: string; status: string };
type Operation = "delete" | "reject" | "restore" | "unpublish";
const management = {
  delete: ["Delete", "Permanently removes the article and any public copy. A minimal duplicate record is retained. This cannot be undone."],
  reject: ["Reject", "Moves the article to Rejected. It can be returned to Pending for a new review."],
  restore: ["Return to Pending", "Returns the article to the review queue. Publication still requires preview and approval."],
  unpublish: ["Unpublish", "Removes the article from the public website and returns it to Pending for review."],
} as const;

export function Submit({ children, busy = "Saving…", className = "btn-primary", disabled = false }: {
  children: ReactNode; busy?: string; className?: string; disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return <button type="submit" disabled={disabled || pending} aria-busy={pending} className={className}>{pending ? busy : children}</button>;
}

export function CollectionRefresh({ active }: { active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 20000);
    return () => window.clearInterval(timer);
  }, [active, router]);
  return null;
}

type Selection = {
  selected: string[];
  toggle: (id: string) => void;
  ask: (op: Operation, rows: Story[]) => void;
};
const Context = createContext<Selection | null>(null);
function useSelection() {
  const ctx = useContext(Context);
  if (!ctx) throw new Error("Review controls require the review queue");
  return ctx;
}
export function StoryCheckbox({ id, title }: { id: string; title: string }) {
  const { selected, toggle } = useSelection();
  return <input type="checkbox" aria-label={`Select ${title}`} checked={selected.includes(id)} onChange={() => toggle(id)} className="mt-1 h-4 w-4 shrink-0" />;
}
function eligible(op: Operation, status: string) {
  return op === "delete" || (op === "reject" && status === "PENDING") ||
    (op === "restore" && status === "REJECTED") || (op === "unpublish" && status === "APPROVED");
}
export function StoryActions({ story }: { story: Story }) {
  const { ask } = useSelection();
  return (Object.keys(management) as Operation[]).filter(op => eligible(op, story.status)).map(op => (
    <button key={op} type="button" className={`btn-ghost ${op === "delete" ? "text-bad" : ""}`} onClick={() => ask(op, [story])}>{management[op][0]}</button>
  ));
}
export function ReviewControls({ rows, context, children }: { rows: Story[]; context:string; children: ReactNode }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [decision, setDecision] = useState<{ op: Operation; rows: Story[] } | null>(null);
  const master = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const router = useRouter();
  const chosen = rows.filter(row => selected.includes(row.id));
  const all = rows.length > 0 && chosen.length === rows.length;
  useEffect(() => {
    if (master.current) master.current.indeterminate = chosen.length > 0 && !all;
  }, [all, chosen.length]);
  useEffect(() => {
    if (decision && !dialog.current?.open) dialog.current?.showModal();
  }, [decision]);
  const toggle = (id: string) => setSelected(ids => ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id]);
  return (
    <Context.Provider value={{ selected, toggle, ask: (op, items) => setDecision({ op, rows: items }) }}>
      {rows.length > 0 && <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg border border-line bg-sunken p-3 text-sm">
        <label className="flex items-center gap-2 font-medium"><input ref={master} type="checkbox" checked={all} onChange={() => setSelected(all ? [] : rows.map(row => row.id))} />Select all on this page</label>
        <span aria-live="polite" className="text-muted">{chosen.length} selected</span>
        <button type="button" className="text-brand underline disabled:opacity-50" disabled={!chosen.length} onClick={() => setSelected([])}>Deselect all</button>
        {chosen.length > 0 && <div className="flex w-full flex-wrap items-center gap-2 border-t border-line pt-3">
          {chosen.every(row => row.status === "PENDING") && <button className="btn-primary" onClick={() => {
            const query = new URLSearchParams(chosen.map(row => ["id", row.id]));
            query.set("queue", context);
            router.push("/portal/admin/news/preview?" + query.toString());
          }}>Preview for bulk approval</button>}
          {(["reject", "unpublish", "restore", "delete"] as const).filter(op => chosen.every(row => eligible(op, row.status))).map(op =>
            <button key={op} className={`btn-secondary ${op === "delete" ? "text-bad" : ""}`} onClick={() => setDecision({ op, rows: chosen })}>{management[op][0]} selected</button>
          )}
        </div>}
      </div>}
      {children}
      <dialog ref={dialog} onClose={() => setDecision(null)} aria-labelledby={heading}
        className="fixed inset-0 m-auto max-h-[85dvh] w-[min(30rem,calc(100vw-2rem))] overflow-auto rounded-xl border border-line bg-paper p-5 text-ink shadow-float backdrop:bg-black/50">
        {decision && <>
          <h2 id={heading} className="h2">{management[decision.op][0]} {decision.rows.length === 1 ? "this story" : `these ${decision.rows.length} stories`}?</h2>
          <p className="mt-3 text-sm text-muted">{management[decision.op][1]}</p>
          <ul className="my-3 max-h-36 list-inside list-disc overflow-y-auto text-sm">{decision.rows.map(row => <li key={row.id}>{row.title}</li>)}</ul>
          <form action={async (form) => {
            const message = await reviewDialogAction(form);
            // Use a real document navigation so the server-rendered notice cannot
            // be lost in a competing App Router refresh or redirect transition.
            window.location.assign(queueHref(context,message));
          }} className="flex flex-wrap gap-2">
            <input type="hidden" name="op" value={decision.op} /><input type="hidden" name="confirm" value="yes" />
            {decision.rows.map(row => <span key={row.id} hidden><input type="hidden" name="id" value={row.id} /><input type="hidden" name="revised" value={row.revised} /></span>)}
            <button type="button" autoFocus className="btn-secondary" onClick={() => dialog.current?.close()}>Cancel</button>
            <Submit busy="Applying…">{management[decision.op][0]}</Submit>
          </form>
        </>}
      </dialog>
    </Context.Provider>
  );
}
