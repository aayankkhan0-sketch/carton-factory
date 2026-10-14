"use client";

import { useActionState } from "react";
import type { SimpleState } from "@/lib/orders";

type Props = {
  action: (state: SimpleState, formData: FormData) => Promise<SimpleState>;
  current: string;
  target: string;
  label: string;
};

export function AdvanceButton({ action, current, target, label }: Props) {
  const [state, formAction, pending] = useActionState(action, {} as SimpleState);

  return (
    <form action={formAction} className="mt-3 space-y-2">
      <input type="hidden" name="expected" value={current} />
      <input type="hidden" name="target" value={target} />
      {state.error && <p className="text-sm font-medium text-red-700">{state.error}</p>}
      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-12 w-full items-center justify-center rounded-md bg-blue-600 px-4 text-base font-medium text-white hover:bg-blue-700 disabled:opacity-50"
      >
        {pending ? "Moving..." : label}
      </button>
    </form>
  );
}

