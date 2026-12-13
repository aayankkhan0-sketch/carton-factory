"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { SimpleState } from "@/lib/orders";

type Props = {
  action: (state: SimpleState, formData: FormData) => Promise<SimpleState>;
  drivers: { id: string; name: string }[];
  initialDriverId: string;
  initialVehicle: string;
  initialFreight: string;
  backHref: string;
};

export function ChallanEditForm({
  action,
  drivers,
  initialDriverId,
  initialVehicle,
  initialFreight,
  backHref,
}: Props) {
  const [state, formAction, pending] = useActionState(action, {} as SimpleState);
  const [driverId, setDriverId] = useState(initialDriverId);
  const [vehicle, setVehicle] = useState(initialVehicle);
  const [freight, setFreight] = useState(initialFreight);

  return (
    <form action={formAction} className="space-y-5">
      {state.error && (
        <p className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">{state.error}</p>
      )}

      <div className="space-y-2">
        <Label htmlFor="driverId">Driver</Label>
        <select
          id="driverId"
          name="driverId"
          value={driverId}
          onChange={(e) => setDriverId(e.target.value)}
          className="h-12 w-full rounded-md border border-input bg-transparent px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <option value="">No driver recorded</option>
          {drivers.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
        <p className="text-sm text-gray-500">
          <Link href="/suppliers/new" className="underline">
            Driver not in the list? Add a supplier (type: Driver / transporter)
          </Link>
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="vehicleNumber">Vehicle number</Label>
          <Input
            id="vehicleNumber"
            name="vehicleNumber"
            value={vehicle}
            onChange={(e) => setVehicle(e.target.value)}
            maxLength={20}
            className="h-12 text-base"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="freight">Freight you pay for this trip (Rs.)</Label>
          <Input
            id="freight"
            name="freight"
            value={freight}
            onChange={(e) => setFreight(e.target.value)}
            inputMode="decimal"
            className="h-12 text-base"
          />
        </div>
      </div>

      <p className="text-sm text-gray-500">
        Changing the driver or the freight fixes the driver&apos;s bill automatically. The old bill
        is voided with a note.
      </p>

      <div className="flex items-center gap-3">
        <Button
          type="submit"
          disabled={pending}
          className="h-12 bg-blue-600 px-6 text-base hover:bg-blue-700"
        >
          {pending ? "Saving..." : "Save"}
        </Button>
        <Link href={backHref} className="px-3 py-3 text-base text-gray-600 underline">
          Cancel
        </Link>
      </div>
    </form>
  );
}
