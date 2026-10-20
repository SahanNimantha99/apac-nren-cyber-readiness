import Link from "next/link";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/ui";
import { requestReset } from "../../actions/auth";

export const metadata = { title: "Reset password" };

export default function Forgot() {
  return (
    <div className="card w-full max-w-md">
      <h1 className="h2">Reset your password</h1>
      <p className="mt-1 text-sm text-muted">We will email you a link to choose a new password.</p>
      <div className="mt-5">
        <ActionForm action={requestReset} submitLabel="Send reset link">
          <Field label="Email" name="email" type="email" autoComplete="email" required />
        </ActionForm>
      </div>
      <p className="mt-4 text-sm">
        <Link href="/portal/login" className="text-brand hover:underline">← Back to sign in</Link>
      </p>
    </div>
  );
}
