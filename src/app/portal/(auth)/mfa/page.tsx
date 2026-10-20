import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { ActionForm } from "@/components/ActionForm";
import { mfaSetupData, verifyMfa } from "../../actions/auth";

export const metadata = { title: "Two-factor authentication" };

export default async function Mfa() {
  const setup = await mfaSetupData();
  if (!setup) redirect("/portal/login");
  const qr = setup.enrolled ? null : await QRCode.toDataURL(setup.uri, { margin: 1, width: 200 });

  return (
    <div className="card w-full max-w-md">
      <h1 className="h2">Two-factor authentication</h1>
      {setup.enrolled ? (
        <p className="mt-1 text-sm text-muted">Enter the 6-digit code from your authenticator app.</p>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted">
            First sign-in: scan this QR code with an authenticator app (Google Authenticator, Microsoft Authenticator,
            Aegis, 1Password…), then enter the code it shows.
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr!} alt="QR code for authenticator app setup" width={200} height={200} className="mx-auto my-4 rounded border border-line" />
          <details className="mb-4 text-sm">
            <summary className="cursor-pointer text-brand">Can&apos;t scan? Enter the key manually</summary>
            <code className="mt-2 block break-all rounded bg-sunken p-2">{setup.secret}</code>
          </details>
        </>
      )}
      <div className="mt-4">
        <ActionForm action={verifyMfa} submitLabel="Verify and sign in">
          <div>
            <label htmlFor="code" className="label">6-digit code</label>
            <input
              id="code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9 ]{6,7}"
              required
              autoFocus
              className="input text-center text-2xl tracking-[0.4em]"
            />
          </div>
        </ActionForm>
      </div>
    </div>
  );
}
