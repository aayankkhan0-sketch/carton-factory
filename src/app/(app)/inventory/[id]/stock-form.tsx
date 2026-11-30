"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatCents, toCents } from "@/lib/money";
import type { StockFieldName, StockFormState, StockKind } from "@/validations/stock";

type OrderOption = { id: string; label: string };
type SupplierOption = { id: string; name: string; typeLabel: string };

type Props = {
  action: (state: StockFormState, formData: FormData) => Promise<StockFormState>;
  mode: StockKind;
  unit: string;
  currentLabel: string;
  canViewCosts: boolean;
  orders: OrderOption[];
  suppliers: SupplierOption[];
  defaultDate: string;
  backHref: string;
};

const emptyState: StockFormState = {};

const selectClass =
  "h-12 w-full rounded-md border border-input bg-transparent px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-blue-600";
const textareaClass =
  "w-full rounded-md border border-input bg-transparent px-3 py-2 text-base outline-none focus-visible:ring-2 focus-visible:ring-blue-600";

const submitLabels: Record<StockKind, string> = {
  in: "Save Stock In",
  out: "Save Stock Out",
  adjust: "Save Adjustment",
};

export function StockForm({
  action,
  mode,
  unit,
  currentLabel,
  canViewCosts,
  orders,
  suppliers,
  defaultDate,
  backHref,
}: Props) {
  const [state, formAction, pending] = useActionState(action, emptyState);
  const [quantity, setQuantity] = useState("");
  const [unitCost, setUnitCost] = useState("");
  const [supplierId, setSupplierId] = useState("");

  const value = (field: StockFieldName, fallback = "") => state.values?.[field] ?? fallback;
  const error = (field: StockFieldName) => state.errors?.[field];

  const quantityNumber = /^\d+(\.\d{1,2})?$/.test(quantity) ? Number(quantity) : 0;
  const costCents = /^\d+(\.\d{1,2})?$/.test(unitCost) ? toCents(unitCost) : 0;
  const liveTotal = Math.round(quantityNumber * costCents);

  return (
    <form action={formAction} className="space-y-5">
      {state.message && (
        <p className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">{state.message}</p>
      )}

      <p className="rounded-lg bg-gray-100 p-3 text-base">
        Current stock: <span className="font-bold">{currentLabel}</span>
      </p>

      <div className="space-y-2">
        <Label htmlFor="txDate">Date *</Label>
        <Input
          id="txDate"
          name="txDate"
          type="date"
          defaultValue={value("txDate", defaultDate)}
          max={defaultDate}
          className="h-12 max-w-xs text-base"
          required
        />
        {error("txDate") && <p className="text-sm text-red-600">{error("txDate")}</p>}
      </div>

      {mode === "adjust" && (
        <div className="space-y-2">
          <Label htmlFor="direction">What is the correction? *</Label>
          <select
            id="direction"
            name="direction"
            defaultValue={value("direction")}
            className={selectClass}
            required
          >
            <option value="" disabled>
              Choose...
            </option>
            <option value="increase">Increase stock (found more than recorded)</option>
            <option value="decrease">Decrease stock (found less than recorded)</option>
          </select>
          {error("direction") && <p className="text-sm text-red-600">{error("direction")}</p>}
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="quantity">
          {mode === "adjust" ? "Amount to change" : "Quantity"} ({unit}) *
        </Label>
        <Input
          id="quantity"
          name="quantity"
          inputMode="decimal"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          className="h-12 text-base"
          required
        />
        {error("quantity") && <p className="text-sm text-red-600">{error("quantity")}</p>}
      </div>

      {mode === "in" && (
        <>
          <div className="space-y-2">
            <Label htmlFor="supplierId">Supplier</Label>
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
            {error("supplierId") && <p className="text-sm text-red-600">{error("supplierId")}</p>}
            <p className="text-sm text-gray-500">
              {supplierId
                ? "This purchase is added to the supplier's khata (what you owe) and counts as money out when you pay them."
                : "A quick cash purchase. It is not added to any khata and counts as money out today."}{" "}
              <Link href="/suppliers/new" className="underline">
                Supplier not in the list? Add a supplier
              </Link>
            </p>
          </div>

          {supplierId === "" && (
            <div className="space-y-2">
              <Label htmlFor="supplierName">Name of the seller (optional)</Label>
              <Input
                id="supplierName"
                name="supplierName"
                defaultValue={value("supplierName")}
                placeholder="e.g. Local shop"
                autoComplete="off"
                className="h-12 text-base"
              />
              {error("supplierName") && (
                <p className="text-sm text-red-600">{error("supplierName")}</p>
              )}
            </div>
          )}

          {canViewCosts && (
            <div className="space-y-2">
              <Label htmlFor="unitCost">
                Cost per {unit} (Rs.){supplierId ? " *" : ""}
              </Label>
              <Input
                id="unitCost"
                name="unitCost"
                inputMode="decimal"
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
                className="h-12 text-base"
              />
              {liveTotal > 0 && (
                <p className="text-base">
                  Total cost: <span className="font-bold">{formatCents(liveTotal)}</span>
                </p>
              )}
              {error("unitCost") && <p className="text-sm text-red-600">{error("unitCost")}</p>}
            </div>
          )}
        </>
      )}

      {mode === "out" && (
        <div className="space-y-2">
          <Label htmlFor="orderId">Used for order (optional)</Label>
          <select id="orderId" name="orderId" defaultValue={value("orderId")} className={selectClass}>
            <option value="">Not linked to an order</option>
            {orders.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
          {error("orderId") && <p className="text-sm text-red-600">{error("orderId")}</p>}
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="note">{mode === "adjust" ? "Reason *" : "Note (optional)"}</Label>
        <textarea
          id="note"
          name="note"
          rows={3}
          defaultValue={value("note")}
          placeholder={mode === "adjust" ? "e.g. Stock count on 14 October" : ""}
          className={textareaClass}
        />
        {error("note") && <p className="text-sm text-red-600">{error("note")}</p>}
      </div>

      <div className="flex items-center gap-3">
        <Button
          type="submit"
          disabled={pending}
          className="h-12 bg-blue-600 px-6 text-base hover:bg-blue-700"
        >
          {pending ? "Saving..." : submitLabels[mode]}
        </Button>
        <Link href={backHref} className="px-3 py-3 text-base text-gray-600 underline">
          Cancel
        </Link>
      </div>
    </form>
  );
}
