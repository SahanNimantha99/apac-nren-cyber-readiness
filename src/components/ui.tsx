// Small reusable UI building blocks shared by the public site and the portal.
// Styling uses the design tokens and utilities in src/app/globals.css.

import { CircleCheck, Info, TriangleAlert } from "lucide-react";
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

// ---------- Status pills ----------

const SUBMISSION_STATUS: Record<string, { label: string; className: string }> = {
  NOT_STARTED: { label: "Not started", className: "bg-sunken text-muted" },
  DRAFT: { label: "Draft", className: "bg-warn-soft text-warn" },
  SUBMITTED: { label: "Submitted for review", className: "bg-brand-soft text-brand" },
  RETURNED: { label: "Returned with comments", className: "bg-bad-soft text-bad" },
  APPROVED: { label: "Approved", className: "bg-ok-soft text-ok" },
};

const ROUND_STATUS: Record<string, { label: string; className: string }> = {
  DRAFT: { label: "Draft", className: "bg-sunken text-muted" },
  OPEN: { label: "Open", className: "bg-ok-soft text-ok" },
  CLOSED: { label: "Closed", className: "bg-warn-soft text-warn" },
  PUBLISHED: { label: "Published", className: "bg-brand-soft text-brand" },
};

export function StatusPill({ status, kind = "submission" }: { status: string; kind?: "submission" | "round" }) {
  const s = (kind === "round" ? ROUND_STATUS : SUBMISSION_STATUS)[status] ?? { label: status.toLowerCase(), className: "bg-sunken text-muted" };
  return <span className={`pill ${s.className}`}>{s.label}</span>;
}

export const submissionStatusLabel = (status: string) => SUBMISSION_STATUS[status]?.label ?? status;

// ---------- Notices ----------

export function Notice({ tone, children }: { tone: "error" | "success" | "info"; children: ReactNode }) {
  const { cls, Icon } = {
    error: { cls: "border-bad/30 bg-bad-soft text-bad", Icon: TriangleAlert },
    success: { cls: "border-ok/30 bg-ok-soft text-ok", Icon: CircleCheck },
    info: { cls: "border-line bg-sunken text-ink", Icon: Info },
  }[tone];
  return (
    <p role={tone === "error" ? "alert" : "status"} className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm ${cls}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  );
}

// ---------- Page header ----------

export function PageHeader({ title, intro, actions }: { title: string; intro?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="h1">{title}</h1>
        {intro && <p className="mt-2 max-w-3xl text-muted">{intro}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

// ---------- Form fields (label always linked to its control) ----------

type FieldBase = { label: string; name: string; hint?: string; className?: string };

export function Field({ label, name, hint, className, ...rest }: FieldBase & InputHTMLAttributes<HTMLInputElement>) {
  const id = rest.id ?? `f-${name}`;
  return (
    <div className={className}>
      <label htmlFor={id} className="label">{label}</label>
      <input id={id} name={name} className="input" aria-describedby={hint ? `${id}-hint` : undefined} {...rest} />
      {hint && <p id={`${id}-hint`} className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function TextArea({ label, name, hint, className, ...rest }: FieldBase & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = rest.id ?? `f-${name}`;
  return (
    <div className={className}>
      <label htmlFor={id} className="label">{label}</label>
      <textarea id={id} name={name} className="input" aria-describedby={hint ? `${id}-hint` : undefined} {...rest} />
      {hint && <p id={`${id}-hint`} className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function Select({
  label,
  name,
  hint,
  className,
  options,
  ...rest
}: FieldBase & SelectHTMLAttributes<HTMLSelectElement> & { options: { value: string; label: string }[] }) {
  const id = rest.id ?? `f-${name}`;
  return (
    <div className={className}>
      <label htmlFor={id} className="label">{label}</label>
      <select id={id} name={name} className="input" aria-describedby={hint ? `${id}-hint` : undefined} {...rest}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      {hint && <p id={`${id}-hint`} className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

// ---------- Empty state ----------

export function EmptyState({ children }: { children: ReactNode }) {
  return <div className="card text-muted">{children}</div>;
}
