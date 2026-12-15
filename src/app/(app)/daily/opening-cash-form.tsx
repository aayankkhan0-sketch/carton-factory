"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { SimpleState } from "@/lib/orders";

type Props = {
  action: (state: SimpleState, formData: FormData) => Promise<SimpleState>;
  defaultDate: string;
  maxDate: string;
  defaultAmount: string;
};

export function OpeningCashForm({ action, defaultDate, maxDate, defaultAmount }: Props) {
  const [state, formAction, pending] = useActionState(action, {} as SimpleState);

  return (
    <form action={formAction} className="space-y-4">
      {state.error && (
        <p className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">{state.error}</p>
      )}
      {state.ok && <p className="text-sm font-medium text-green-700">Saved.</p>}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="amount">Cash in the drawer (Rs.) *</Label>
          <Input
            id="amount"
            name="amount"
            inputMode="decimal"
            defaultValue={defaultAmount}
            className="h-12 text-base"
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="asOf">At the start of this day *</Label>
          <Input
            id="asOf"
            name="asOf"
            type="date"
            defaultValue={defaultDate}
            max={maxDate}
            className="h-12 text-base"
            required
          />
        </div>
      </div>

      <Button
        type="submit"
        disabled={pending}
        className="h-12 bg-blue-600 px-6 text-base hover:bg-blue-700"
      >
        {pending ? "Saving..." : "Save"}
      </Button>
    </form>
  );
}
