"use client";
import { useActionState } from "react";
import { Notice } from "./ui";
import type { FormState } from "@/app/portal/actions/auth";
export function ReviewForm({ action, children }: {action: (state: FormState, form: FormData) => Promise<FormState>; children: React.ReactNode}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return <form action={formAction} className="space-y-6">
    {state?.error && <div role="alert"><Notice tone="error">{state.error}</Notice></div>}
    <fieldset disabled={pending} className="min-w-0 space-y-6">{children}</fieldset>
  </form>;
}
