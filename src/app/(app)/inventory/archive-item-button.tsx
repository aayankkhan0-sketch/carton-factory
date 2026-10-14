"use client";

export function ArchiveItemButton({ action }: { action: () => Promise<void> }) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        const ok = window.confirm(
          "Archive this item? It will be hidden from the stock list. Its history stays safe, and you can restore it later."
        );
        if (!ok) e.preventDefault();
      }}
    >
      <button
        type="submit"
        className="inline-flex h-11 items-center rounded-md border border-red-300 px-5 text-base font-medium text-red-700 hover:bg-red-50"
      >
        Archive Item
      </button>
    </form>
  );
}

