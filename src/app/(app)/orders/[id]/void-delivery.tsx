"use client";

import { useActionState, useState } from "react";
import type { SimpleState } from "@/lib/orders";

type Props = {
  action: (state: SimpleState, formData: FormData) => Promise<SimpleState>;
};

export function VoidDelivery({ action }: Props) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(action, {} as SimpleState);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-sm text-red-700 underline"
      >
        Void this delivery
      </button>
    );
  }

  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!window.confirm("Void this delivery? The order status will be recalculated.")) {
          e.preventDefault();
        }
      }}
      className="mt-2 space-y-3 rounded-xl border border-red-200 bg-red-50 p-3"
    >
      {state.error && <p className="text-sm font-medium text-red-700">{state.error}</p>}
      <textarea
        name="reason"
        rows={2}
        placeholder="Why is this delivery being voided?"
        className="w-full rounded-md border border-red-300 bg-white px-3 py-2 text-base outline-none"
        required
      />
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-10 items-center rounded-md bg-red-700 px-4 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-50"
        >
          {pending ? "Voiding..." : "Confirm Void"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="text-sm text-gray-700 underline">
          Keep delivery
        </button>
      </div>
    </form>
  );
}

