import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/ui";
import { resetPassword } from "../../actions/auth";

export const metadata = { title: "Choose a new password" };

export default async function Reset({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <div className="card w-full max-w-md">
      <h1 className="h2">Choose a new password</h1>
      <div className="mt-5">
        <ActionForm action={resetPassword} submitLabel="Update password">
          <input type="hidden" name="token" value={token ?? ""} />
          <Field label="New password" name="password" type="password" required minLength={12} maxLength={72} autoComplete="new-password" hint="At least 12 characters, with a letter and a number." />
          <Field label="Confirm password" name="confirm" type="password" required autoComplete="new-password" />
        </ActionForm>
      </div>
    </div>
  );
}
