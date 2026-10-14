"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { INVENTORY_CATEGORIES, INVENTORY_UNITS, isDecimalUnit } from "@/lib/inventory";
import type { ItemFieldName, ItemFormState } from "@/validations/inventory";

type Props = {
  action: (state: ItemFormState, formData: FormData) => Promise<ItemFormState>;
  initial?: Partial<Record<ItemFieldName, string>>;
  mode: "create" | "edit";
  unitLocked?: boolean;
  submitLabel: string;
  cancelHref: string;
};

const emptyState: ItemFormState = {};

const selectClass =
  "h-12 w-full rounded-md border border-input bg-transparent px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-blue-600";
const textareaClass =
  "w-full rounded-md border border-input bg-transparent px-3 py-2 text-base outline-none focus-visible:ring-2 focus-visible:ring-blue-600";

export function ItemForm({ action, initial, mode, unitLocked = false, submitLabel, cancelHref }: Props) {
  const [state, formAction, pending] = useActionState(action, emptyState);

  const value = (field: ItemFieldName, fallback = "") =>
    state.values?.[field] ?? initial?.[field] ?? fallback;
  const error = (field: ItemFieldName) => state.errors?.[field];

  const [unit, setUnit] = useState<string>(value("unit", ""));
  const hint = !unit
    ? ""
    : isDecimalUnit(unit)
    ? "Decimals are allowed (for example 12.5)."
    : "Whole numbers only.";

  return (
    <form action={formAction} className="space-y-5">
      {state.message && (
        <p className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">{state.message}</p>
      )}

      <div className="space-y-2">
        <Label htmlFor="name">Item name *</Label>
        <Input
          id="name"
          name="name"
          defaultValue={value("name")}
          placeholder="e.g. Kraft Paper"
          className="h-12 text-base"
          required
        />
        {error("name") && <p className="text-sm text-red-600">{error("name")}</p>}
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="category">Category *</Label>
          <select
            id="category"
            name="category"
            defaultValue={value("category")}
            className={selectClass}
            required
          >
            <option value="" disabled>
              Choose a category...
            </option>
            {INVENTORY_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          {error("category") && <p className="text-sm text-red-600">{error("category")}</p>}
        </div>

        <div className="space-y-2">
          <Label htmlFor="unit">Unit *</Label>
          {unitLocked ? (
            <>
              <p className="rounded-md border bg-gray-50 px-3 py-3 text-base">{unit}</p>
              <input type="hidden" name="unit" value={unit} />
              <p className="text-sm text-gray-500">
                The unit cannot be changed once stock has been recorded.
              </p>
            </>
          ) : (
            <select
              id="unit"
              name="unit"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className={selectClass}
              required
            >
              <option value="" disabled>
                Choose a unit...
              </option>
              {INVENTORY_UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          )}
          {error("unit") && <p className="text-sm text-red-600">{error("unit")}</p>}
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="minStock">Minimum stock level</Label>
          <Input
            id="minStock"
            name="minStock"
            inputMode="decimal"
            defaultValue={value("minStock")}
            placeholder="0"
            className="h-12 text-base"
          />
          <p className="text-sm text-gray-500">
            You get a low-stock warning at or below this level. {hint}
          </p>
          {error("minStock") && <p className="text-sm text-red-600">{error("minStock")}</p>}
        </div>

        {mode === "create" && (
          <div className="space-y-2">
            <Label htmlFor="openingQty">Opening quantity (optional)</Label>
            <Input
              id="openingQty"
              name="openingQty"
              inputMode="decimal"
              defaultValue={value("openingQty")}
              placeholder="How much do you have right now?"
              className="h-12 text-base"
            />
            <p className="text-sm text-gray-500">Saved as &quot;Opening stock&quot; in the history.</p>
            {error("openingQty") && <p className="text-sm text-red-600">{error("openingQty")}</p>}
          </div>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="notes">Notes</Label>
        <textarea
          id="notes"
          name="notes"
          rows={3}
          defaultValue={value("notes")}
          className={textareaClass}
        />
        {error("notes") && <p className="text-sm text-red-600">{error("notes")}</p>}
      </div>

      <div className="flex items-center gap-3">
        <Button
          type="submit"
          disabled={pending}
          className="h-12 bg-blue-600 px-6 text-base hover:bg-blue-700"
        >
          {pending ? "Saving..." : submitLabel}
        </Button>
        <Link href={cancelHref} className="px-3 py-3 text-base text-gray-600 underline">
          Cancel
        </Link>
      </div>
    </form>
  );
}

