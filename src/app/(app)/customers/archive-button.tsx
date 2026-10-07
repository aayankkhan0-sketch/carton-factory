"use client";

export function ArchiveButton({ action }: { action: () => Promise<void> }) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        const ok = window.confirm(
          "Archive this customer? They will be hidden from the customer list. Their orders and payments stay safe, and you can restore them later."
        );
        if (!ok) e.preventDefault();
      }}
    >
      <button
        type="submit"
        className="inline-flex h-11 items-center rounded-md border border-red-300 px-5 text-base font-medium text-red-700 hover:bg-red-50"
      >
        Archive Customer
      </button>
    </form>
  );
}
