"use client";

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex h-11 items-center rounded-md border px-5 text-base font-medium hover:bg-gray-100"
    >
      Print / Save as PDF
    </button>
  );
}
