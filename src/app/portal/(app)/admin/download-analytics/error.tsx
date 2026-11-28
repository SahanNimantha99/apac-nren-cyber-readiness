"use client";
export default function ErrorView({ reset }: { reset: () => void }) {
  return (
    <section className="card">
      <h2 className="h2">Download analytics unavailable</h2>
      <button onClick={reset} className="btn-secondary mt-3">
        Try again
      </button>
    </section>
  );
}
