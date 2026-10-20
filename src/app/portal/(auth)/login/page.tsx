import Link from "next/link";
import { ActionForm } from "@/components/ActionForm";
import { Field, Notice } from "@/components/ui";
import { login } from "../../actions/auth";

export const metadata = { title: "Sign in" };

export default async function Login({ searchParams }: { searchParams: Promise<{ reset?: string }> }) {
  const sp = await searchParams;
  return (
    <div className="card w-full max-w-md">
      <h1 className="h2">Sign in to the NREN portal</h1>
      <p className="mt-1 text-sm text-muted">You will be asked for a code from your authenticator app.</p>
      {sp.reset && <div className="mt-3"><Notice tone="success">Password updated. Please sign in.</Notice></div>}
      <div className="mt-5">
        <ActionForm action={login} submitLabel="Continue">
          <Field label="Email" name="email" type="email" autoComplete="username" required />
          <Field label="Password" name="password" type="password" autoComplete="current-password" required />
        </ActionForm>
      </div>
      <div className="mt-4 flex justify-between text-sm">
        <Link href="/portal/forgot" className="text-brand hover:underline">Forgot password?</Link>
        <Link href="/portal/signup" className="text-brand hover:underline">Request access</Link>
      </div>
    </div>
  );
}
