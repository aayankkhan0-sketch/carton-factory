"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { SimpleState } from "@/lib/orders";

export type DeliveryRow = {
  id: string;
  label: string;
  size: string;
  ordered: number;
  delivered: number;
  remaining: number;
};

type Props = {
  action: (state: SimpleState, formData: FormData) => Promise<SimpleState>;
  rows: DeliveryRow[];
  drivers: { id: string; name: string }[];
  defaultDate: string;
  minDate: string;
  maxDate: string;
  backHref: string;
};

const selectClass =
  "h-12 w-full rounded-md border border-input bg-transparent px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-blue-600";

export function DeliveryForm({
  action,
  rows,
  drivers,
  defaultDate,
  minDate,
  maxDate,
  backHref,
}: Props) {
  const [state, formAction, pending] = useActionState(action, {} as SimpleState);
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [date, setDate] = useState(defaultDate);
  const [notes, setNotes] = useState("");
  const [driverId, setDriverId] = useState("");
  const [vehicle, setVehicle] = useState("");
  const [freight, setFreight] = useState("");

  const total = rows.reduce((sum, row) => {
    const raw = quantities[row.id] ?? "";
    return sum + (/^\d+$/.test(raw) ? Number(raw) : 0);
  }, 0);

  return (
    <form action={formAction} className="space-y-6">
      {state.error && (
        <p className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">{state.error}</p>
      )}

      <div className="space-y-2">
        <Label htmlFor="deliveryDate">Delivery date *</Label>
        <Input
          id="deliveryDate"
          name="deliveryDate"
          type="date"
          value={date}
          min={minDate}
          max={maxDate}
          onChange={(e) => setDate(e.target.value)}
          className="h-12 max-w-xs text-base"
          required
        />
      </div>

      <div className="space-y-4">
        <h2 className="text-lg font-bold">How many boxes are being delivered?</h2>

        {rows.map((row) => (
          <div key={row.id} className="space-y-3 rounded-xl border p-4">
            <div>
              <p className="font-semibold">{row.label}</p>
              {row.size && <p className="text-sm text-gray-600">{row.size}</p>}
              <p className="text-sm text-gray-600">
                Ordered {row.ordered.toLocaleString("en-US")} · Delivered{" "}
                {row.delivered.toLocaleString("en-US")} ·{" "}
                <span className="font-semibold">
                  Remaining {row.remaining.toLocaleString("en-US")}
                </span>
              </p>
            </div>

            {row.remaining > 0 ? (
              <div className="flex items-end gap-2">
                <div className="flex-1 space-y-2">
                  <Label htmlFor={`qty_${row.id}`}>Quantity delivered now</Label>
                  <Input
                    id={`qty_${row.id}`}
                    name={`qty_${row.id}`}
                    value={quantities[row.id] ?? ""}
                    onChange={(e) =>
                      setQuantities((previous) => ({ ...previous, [row.id]: e.target.value }))
                    }
                    inputMode="numeric"
                    placeholder={`up to ${row.remaining.toLocaleString("en-US")}`}
                    className="h-12 text-base"
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setQuantities((previous) => ({ ...previous, [row.id]: String(row.remaining) }))
                  }
                  className="inline-flex h-12 items-center rounded-md border px-4 text-sm font-medium hover:bg-gray-100"
                >
                  All remaining
                </button>
              </div>
            ) : (
              <p className="font-medium text-green-700">Fully delivered</p>
            )}
          </div>
        ))}
      </div>

      <div className="space-y-4 rounded-xl border p-4">
        <h2 className="text-lg font-bold">Transport (optional)</h2>

        <div className="space-y-2">
          <Label htmlFor="driverId">Driver</Label>
          <select
            id="driverId"
            name="driverId"
            value={driverId}
            onChange={(e) => setDriverId(e.target.value)}
            className={selectClass}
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
              placeholder="e.g. LEA-1234"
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
          The freight is added to the driver&apos;s khata as a bill. The vehicle number and driver
          are printed on the challan.
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="notes">Notes (optional)</Label>
        <textarea
          id="notes"
          name="notes"
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="e.g. Delivered to the warehouse gate"
          className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-base outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        />
      </div>

      <div className="rounded-xl bg-gray-100 p-4 text-xl">
        Boxes in this delivery: <span className="font-bold">{total.toLocaleString("en-US")}</span>
      </div>

      <div className="flex items-center gap-3">
        <Button
          type="submit"
          disabled={pending}
          className="h-12 bg-blue-600 px-6 text-base hover:bg-blue-700"
        >
          {pending ? "Saving..." : "Save Delivery"}
        </Button>
        <Link href={backHref} className="px-3 py-3 text-base text-gray-600 underline">
          Cancel
        </Link>
      </div>
    </form>
  );
}
