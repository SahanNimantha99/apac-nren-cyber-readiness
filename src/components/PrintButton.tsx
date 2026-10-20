"use client";

/** Opens the browser print dialog, where the user can choose "Save as PDF". */
export function PrintButton({ label = "Save as PDF" }: { label?: string }) {
  return (
    <button type="button" className="btn-secondary" onClick={() => window.print()}>
      {label}
    </button>
  );
}
