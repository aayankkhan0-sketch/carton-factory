"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatCents, toCents } from "@/lib/money";
import type { SimpleState } from "@/lib/orders";
import type {
  RollFieldName,
  RollFormState,
  UseRollFieldName,
  UseRollFormState,
} from "@/validations/roll";

const selectClass =
  "h-12 w-full rounded-md border border-input bg-transparent px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-blue-600";
const textareaClass =
  "w-full rounded-md border border-input bg-transparent px-3 py-2 text-base outline-none focus-visible:ring-2 focus-visible:ring-blue-600";
const submitClass = "h-12 bg-blue-600 px-6 text-base hover:bg-blue-700";

function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">{message}</p>;
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="text-sm text-red-600">{message}</p>;
}

// ---------- Register a roll ----------

export function RollForm({
  action,
  items,
  suppliers,
  canViewCosts,
  defaultDate,
  submissionKey,
  backHref,
}: {
  action: (state: RollFormState, formData: FormData) => Promise<RollFormState>;
  items: { id: string; name: string }[];
  suppliers: { id: string; name: string; typeLabel: string }[];
  canViewCosts: boolean;
  defaultDate: string;
  submissionKey: string;
  backHref: string;
}) {
  const [state, formAction, pending] = useActionState(action, {} as RollFormState);
  const [supplierId, setSupplierId] = useState("");
  const [weight, setWeight] = useState("");
  const [cost, setCost] = useState("");

  const value = (field: RollFieldName, fallback = "") => state.values?.[field] ?? fallback;
  const error = (field: RollFieldName) => state.errors?.[field];

  const weightNumber = /^\d+(\.\d{1,2})?$/.test(weight) ? Number(weight) : 0;
  const costCents = /^\d+(\.\d{1,2})?$/.test(cost) ? toCents(cost) : 0;
  const total = Math.round(weightNumber * costCents);

  return (
    <form action={formAction} className="space-y-5">
      <FormError message={state.message} />
      <input type="hidden" name="submissionKey" value={submissionKey} />

      <div className="space-y-2">
        <Label htmlFor="itemId">Paper type (inventory item, counted in KG) *</Label>
        <select
          id="itemId"
          name="itemId"
          defaultValue={value("itemId")}
          className={selectClass}
          required
        >
          <option value="" disabled>
            Choose...
          </option>
          {items.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
        </select>
        <FieldError message={error("itemId")} />
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="millName">Mill / manufacturer</Label>
          <Input
            id="millName"
            name="millName"
            defaultValue={value("millName")}
            placeholder="e.g. Century Paper"
            className="h-12 text-base"
          />
          <FieldError message={error("millName")} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="millRollNo">Mill&apos;s roll number</Label>
          <Input
            id="millRollNo"
            name="millRollNo"
            defaultValue={value("millRollNo")}
            className="h-12 text-base"
          />
          <FieldError message={error("millRollNo")} />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="quality">Quality / GSM</Label>
        <Input
          id="quality"
          name="quality"
          defaultValue={value("quality")}
          placeholder="e.g. Kraft 120 GSM"
          className="h-12 text-base"
        />
        <FieldError message={error("quality")} />
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="widthInches">Roll width (inches) *</Label>
          <Input
            id="widthInches"
            name="widthInches"
            inputMode="decimal"
            defaultValue={value("widthInches")}
            className="h-12 text-base"
            required
          />
          <FieldError message={error("widthInches")} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="weightKg">Weight (kg) *</Label>
          <Input
            id="weightKg"
            name="weightKg"
            inputMode="decimal"
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
            className="h-12 text-base"
            required
          />
          <FieldError message={error("weightKg")} />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="supplierId">Bought from</Label>
        <select
          id="supplierId"
          name="supplierId"
          value={supplierId}
          onChange={(e) => setSupplierId(e.target.value)}
          className={selectClass}
        >
          <option value="">No supplier account (paid at once)</option>
          {suppliers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} — {s.typeLabel}
            </option>
          ))}
        </select>
        <FieldError message={error("supplierId")} />
        <p className="text-sm text-gray-500">
          {supplierId
            ? "The roll is added to the supplier's khata (what you owe) and counts as money out when you pay them."
            : "A cash purchase. It is not added to any khata and counts as money out today."}{" "}
          <Link href="/suppliers/new" className="underline">
            Supplier not in the list? Add a supplier
          </Link>
        </p>
      </div>

      {canViewCosts && (
        <div className="space-y-2">
          <Label htmlFor="costPerKg">Cost per kg (Rs.){supplierId ? " *" : ""}</Label>
          <Input
            id="costPerKg"
            name="costPerKg"
            inputMode="decimal"
            value={cost}
            onChange={(e) => setCost(e.target.value)}
            className="h-12 max-w-xs text-base"
          />
          {total > 0 && (
            <p className="text-base">
              Total cost: <span className="font-bold">{formatCents(total)}</span>
            </p>
          )}
          <FieldError message={error("costPerKg")} />
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="receivedDate">Date received *</Label>
        <Input
          id="receivedDate"
          name="receivedDate"
          type="date"
          defaultValue={value("receivedDate", defaultDate)}
          max={defaultDate}
          className="h-12 max-w-xs text-base"
          required
        />
        <FieldError message={error("receivedDate")} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="notes">Notes</Label>
        <textarea id="notes" name="notes" rows={2} defaultValue={value("notes")} className={textareaClass} />
        <FieldError message={error("notes")} />
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending} className={submitClass}>
          {pending ? "Saving..." : "Register Roll"}
        </Button>
        <Link href={backHref} className="px-3 py-3 text-base text-gray-600 underline">
          Cancel
        </Link>
      </div>
    </form>
  );
}

// ---------- Use a roll ----------

export function UseRollForm({
  action,
  orders,
  remainingKg,
  defaultDate,
  submissionKey,
  backHref,
}: {
  action: (state: UseRollFormState, formData: FormData) => Promise<UseRollFormState>;
  orders: { id: string; label: string }[];
  remainingKg: number;
  defaultDate: string;
  submissionKey: string;
  backHref: string;
}) {
  const [state, formAction, pending] = useActionState(action, {} as UseRollFormState);
  const [quantity, setQuantity] = useState("");

  const value = (field: UseRollFieldName, fallback = "") => state.values?.[field] ?? fallback;
  const error = (field: UseRollFieldName) => state.errors?.[field];

  return (
    <form action={formAction} className="space-y-5">
      <FormError message={state.message} />
      <input type="hidden" name="submissionKey" value={submissionKey} />

      <div className="space-y-2">
        <Label htmlFor="orderId">Used for which order?</Label>
        <select id="orderId" name="orderId" defaultValue={value("orderId")} className={selectClass}>
          <option value="">Not linked to an order</option>
          {orders.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
        <FieldError message={error("orderId")} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="quantity">Weight used (kg) *</Label>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            id="quantity"
            name="quantity"
            inputMode="decimal"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            className="h-12 max-w-xs flex-1 text-base"
            required
          />
          <button
            type="button"
            onClick={() => setQuantity(String(remainingKg))}
            className="inline-flex h-12 items-center rounded-md border px-4 text-sm font-medium hover:bg-gray-100"
          >
            Use all remaining ({remainingKg.toLocaleString("en-US")} kg)
          </button>
        </div>
        <FieldError message={error("quantity")} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="usedDate">Date *</Label>
        <Input
          id="usedDate"
          name="usedDate"
          type="date"
          defaultValue={value("usedDate", defaultDate)}
          max={defaultDate}
          className="h-12 max-w-xs text-base"
          required
        />
        <FieldError message={error("usedDate")} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="note">Note (optional)</Label>
        <Input id="note" name="note" defaultValue={value("note")} className="h-12 text-base" />
        <FieldError message={error("note")} />
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending} className={submitClass}>
          {pending ? "Saving..." : "Save"}
        </Button>
        <Link href={backHref} className="px-3 py-3 text-base text-gray-600 underline">
          Cancel
        </Link>
      </div>
    </form>
  );
}

// ---------- Void ----------

export function VoidButton({
  action,
  label,
}: {
  action: (state: SimpleState, formData: FormData) => Promise<SimpleState>;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(action, {} as SimpleState);

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-sm text-red-700 underline">
        {label}
      </button>
    );
  }

  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!window.confirm("Void this entry? Stock and balances will be recalculated.")) {
          e.preventDefault();
        }
      }}
      className="mt-2 space-y-3 rounded-xl border border-red-200 bg-red-50 p-3"
    >
      {state.error && <p className="text-sm font-medium text-red-700">{state.error}</p>}
      <textarea
        name="reason"
        rows={2}
        placeholder="Why is this being voided?"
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
          Keep it
        </button>
      </div>
    </form>
  );
}
