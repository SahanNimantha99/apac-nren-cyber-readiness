import Link from "next/link";

export default function SignupDone() {
  return (
    <div className="card w-full max-w-md text-center">
      <h1 className="h2">Request received</h1>
      <p className="mt-3 text-muted">
        Thank you. The project team will check your request and link your account to your NREN. You will get an email
        when your account is approved. Then you can sign in and set up two-factor authentication.
      </p>
      <Link href="/" className="btn-secondary mt-6">Back to the website</Link>
    </div>
  );
}
