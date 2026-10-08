"use client";

import { useActionState, useState } from "react";
import type { SimpleState } from "@/lib/orders";

type Props = {
  action: (state: SimpleState, formData: FormData) => Promise<SimpleState>;
};

export function CancelOrder({ action }: Props) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(action, {} as SimpleState);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-11 items-center rounded-md border border-red-300 px-5 text-base font-medium text-red-700 hover:bg-red-50"
      >
        Cancel Order
      </button>
    );
  }

  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!window.confirm("Cancel this order? This cannot be undone.")) e.preventDefault();
      }}
      className="space-y-3 rounded-xl border border-red-200 bg-red-50 p-4"
    >
      <p className="font-semibold text-red-800">Cancel this order</p>
      {state.error && <p className="text-sm font-medium text-red-700">{state.error}</p>}
      <textarea
        name="reason"
        rows={3}
        placeholder="Why is this order being cancelled?"
        className="w-full rounded-md border border-red-300 bg-white px-3 py-2 text-base outline-none"
        required
      />
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-11 items-center rounded-md bg-red-700 px-5 text-base font-medium text-white hover:bg-red-800 disabled:opacity-50"
        >
          {pending ? "Cancelling..." : "Confirm Cancel"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="px-3 py-3 text-base text-gray-700 underline">
          Keep order
        </button>
      </div>
    </form>
  );
}
