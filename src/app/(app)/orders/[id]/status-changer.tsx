"use client";

import { useActionState } from "react";
import {
  FLOW_STATUSES,
  STATUS_LABELS,
  type FlowStatus,
  type SimpleState,
} from "@/lib/orders";

type Props = {
  action: (state: SimpleState, formData: FormData) => Promise<SimpleState>;
  current: FlowStatus;
  canSetAny: boolean;
  outsourcedTo?: string | null;
};

export function StatusChanger({ action, current, canSetAny, outsourcedTo = null }: Props) {
  const [state, formAction, pending] = useActionState(action, {} as SimpleState);

  const index = FLOW_STATUSES.indexOf(current);
  const next = index < FLOW_STATUSES.length - 1 ? FLOW_STATUSES[index + 1] : null;
  const previous = index > 0 ? FLOW_STATUSES[index - 1] : null;

  // An order made by another factory skips our stages until the cartons arrive.
  const waitingForFactory = !!outsourcedTo && current !== "READY";

  return (
    <div className="space-y-4">
      {state.error && (
        <p className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">{state.error}</p>
      )}

      {waitingForFactory ? (
        <form action={formAction} className="space-y-2">
          <input type="hidden" name="expected" value={current} />
          <p className="text-base">
            This order is <span className="font-semibold">with {outsourcedTo}</span>.
          </p>
          <button
            type="submit"
            name="target"
            value="READY"
            disabled={pending}
            className="inline-flex h-12 items-center rounded-md bg-blue-600 px-6 text-base font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            Received from {outsourcedTo} → Ready
          </button>
          <p className="text-sm text-gray-500">
            Their bill is added to their khata when you press this.
          </p>
        </form>
      ) : (
        <form action={formAction} className="flex flex-wrap gap-3">
          <input type="hidden" name="expected" value={current} />
          {next && (
            <button
              type="submit"
              name="target"
              value={next}
              disabled={pending}
              className="inline-flex h-12 items-center rounded-md bg-blue-600 px-6 text-base font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              Move to {STATUS_LABELS[next]} →
            </button>
          )}
          {previous && (
            <button
              type="submit"
              name="target"
              value={previous}
              disabled={pending}
              className="inline-flex h-12 items-center rounded-md border px-5 text-base font-medium hover:bg-gray-100 disabled:opacity-50"
            >
              ← Back to {STATUS_LABELS[previous]}
            </button>
          )}
        </form>
      )}

      {!next && !waitingForFactory && (
        <p className="text-sm text-gray-500">
          This order is ready. Use Record Delivery to send boxes to the customer.
        </p>
      )}

      {canSetAny && (
        <form action={formAction} className="flex flex-wrap items-center gap-2 border-t pt-4">
          <input type="hidden" name="expected" value={current} />
          <label htmlFor="target" className="text-sm text-gray-600">
            Owner: jump to any stage
          </label>
          <select
            id="target"
            name="target"
            defaultValue=""
            className="h-11 rounded-md border border-input bg-transparent px-3 text-base"
            required
          >
            <option value="" disabled>
              Choose stage...
            </option>
            {FLOW_STATUSES.filter((s) => s !== current).map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={pending}
            className="inline-flex h-11 items-center rounded-md border px-5 text-base font-medium hover:bg-gray-100 disabled:opacity-50"
          >
            Set stage
          </button>
        </form>
      )}
    </div>
  );
}
