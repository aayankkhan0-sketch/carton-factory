"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BOX_TYPES } from "@/lib/orders";
import { formatCents, toCents } from "@/lib/money";
import type { MaterialOption } from "@/lib/costing";
import type { QuotationFieldName, QuotationFormState } from "@/validations/quotation";
import {
  CostingEditor,
  type MaterialLineState,
  type OtherLineState,
} from "../orders/costing-editor";
import type { Line } from "../orders/order-form";

type Customer = { id: string; name: string; companyName: string | null };
type Manufacturer = { id: string; name: string };

export type QuotationInitial = Partial<Record<QuotationFieldName, string>> & {
  lines?: Line[];
  materialLines?: MaterialLineState[];
  otherLines?: OtherLineState[];
};

type Props = {
  action: (state: QuotationFormState, formData: FormData) => Promise<QuotationFormState>;
  customers: Customer[];
  manufacturers: Manufacturer[];
  materials: MaterialOption[];
  defaultDate: string;
  initial?: QuotationInitial;
  submitLabel: string;
  cancelHref: string;
};

const emptyState: QuotationFormState = {};

const newLine = (): Line => ({
  boxType: BOX_TYPES[0],
  sizeLabel: "",
  length: "",
  width: "",
  height: "",
  quantity: "",
  rate: "",
});

function lineTotal(line: Line): number {
  const quantity = /^\d+$/.test(line.quantity) ? Number(line.quantity) : 0;
  const rate = /^\d+(\.\d{1,2})?$/.test(line.rate) ? toCents(line.rate) : 0;
  return quantity * rate;
}

const selectClass =
  "h-12 w-full rounded-md border border-input bg-transparent px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-blue-600";
const textareaClass =
  "w-full rounded-md border border-input bg-transparent px-3 py-2 text-base outline-none focus-visible:ring-2 focus-visible:ring-blue-600";

export function QuotationForm({
  action,
  customers,
  manufacturers,
  materials,
  defaultDate,
  initial,
  submitLabel,
  cancelHref,
}: Props) {
  const [state, formAction, pending] = useActionState(action, emptyState);
  const [lines, setLines] = useState<Line[]>(
    initial?.lines && initial.lines.length > 0 ? initial.lines : [newLine()]
  );
  const [customerId, setCustomerId] = useState(initial?.customerId ?? "");
  const [manufacturerId, setManufacturerId] = useState(initial?.manufacturerId ?? "");
  const [manufacturerRate, setManufacturerRate] = useState(initial?.manufacturerRate ?? "");

  const value = (field: QuotationFieldName, fallback = "") =>
    state.values?.[field] ?? initial?.[field] ?? fallback;
  const error = (field: QuotationFieldName) => state.errors?.[field];

  function updateLine(index: number, field: keyof Line, newValue: string) {
    setLines((previous) =>
      previous.map((line, i) => (i === index ? { ...line, [field]: newValue } : line))
    );
  }

  const grandTotal = lines.reduce((sum, line) => sum + lineTotal(line), 0);
  const totalBoxes = lines.reduce(
    (sum, line) => sum + (/^\d+$/.test(line.quantity) ? Number(line.quantity) : 0),
    0
  );

  const rateCents = /^\d+(\.\d{1,2})?$/.test(manufacturerRate) ? toCents(manufacturerRate) : 0;
  const manufacturingCost = totalBoxes * rateCents;
  const manufacturerName = manufacturers.find((m) => m.id === manufacturerId)?.name ?? "";
  const outsourced =
    manufacturerId !== "" && manufacturingCost > 0
      ? { label: `Outside manufacturing (${manufacturerName})`, cents: manufacturingCost }
      : null;

  return (
    <form action={formAction} className="space-y-6">
      {state.message && (
        <p className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">{state.message}</p>
      )}

      <div className="space-y-3">
        <div className="space-y-2">
          <Label htmlFor="customerId">Customer</Label>
          <select
            id="customerId"
            name="customerId"
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
            className={selectClass}
          >
            <option value="">Not a registered customer (type a name)</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.companyName ? ` — ${c.companyName}` : ""}
              </option>
            ))}
          </select>
          {error("customerId") && <p className="text-sm text-red-600">{error("customerId")}</p>}
        </div>

        {customerId === "" && (
          <div className="space-y-2">
            <Label htmlFor="customerName">Name of the person asking *</Label>
            <Input
              id="customerName"
              name="customerName"
              defaultValue={value("customerName")}
              placeholder="e.g. Mr Ahmed (walk-in)"
              className="h-12 text-base"
            />
            {error("customerName") && <p className="text-sm text-red-600">{error("customerName")}</p>}
          </div>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="quoteDate">Date *</Label>
        <Input
          id="quoteDate"
          name="quoteDate"
          type="date"
          defaultValue={value("quoteDate", defaultDate)}
          max={defaultDate}
          className="h-12 max-w-xs text-base"
          required
        />
        {error("quoteDate") && <p className="text-sm text-red-600">{error("quoteDate")}</p>}
      </div>

      <div className="space-y-3 rounded-xl border p-4">
        <h2 className="text-lg font-bold">Made by</h2>

        <div className="space-y-2">
          <Label htmlFor="manufacturerId">Who would make this order?</Label>
          <select
            id="manufacturerId"
            name="manufacturerId"
            value={manufacturerId}
            onChange={(e) => setManufacturerId(e.target.value)}
            className={selectClass}
          >
            <option value="">Our factory</option>
            {manufacturers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          {error("manufacturerId") && (
            <p className="text-sm text-red-600">{error("manufacturerId")}</p>
          )}
        </div>

        {manufacturerId !== "" && (
          <div className="space-y-2">
            <Label htmlFor="manufacturerRate">Rate per box you would pay them (Rs.) *</Label>
            <Input
              id="manufacturerRate"
              name="manufacturerRate"
              inputMode="decimal"
              value={manufacturerRate}
              onChange={(e) => setManufacturerRate(e.target.value)}
              className="h-12 max-w-xs text-base"
            />
            {error("manufacturerRate") && (
              <p className="text-sm text-red-600">{error("manufacturerRate")}</p>
            )}
            {manufacturingCost > 0 && (
              <p className="text-base">
                Their charge:{" "}
                <span className="font-bold">
                  {totalBoxes.toLocaleString("en-US")} boxes × {formatCents(rateCents)} ={" "}
                  {formatCents(manufacturingCost)}
                </span>
              </p>
            )}
            <p className="text-sm text-gray-500">
              This cost is included in the costing and profit below. When you confirm the
              quotation, the new order is made by this factory at this rate.
            </p>
          </div>
        )}

        <Link href="/suppliers/new" className="text-sm text-gray-600 underline">
          Factory not in the list? Add a supplier (type: Other factory)
        </Link>
      </div>

      <div className="space-y-4">
        <h2 className="text-lg font-bold">Boxes in this quotation</h2>

        {lines.map((line, index) => (
          <div key={index} className="space-y-4 rounded-xl border p-4">
            <div className="flex items-center justify-between">
              <p className="font-semibold">Box type {index + 1}</p>
              {lines.length > 1 && (
                <button
                  type="button"
                  onClick={() => setLines((previous) => previous.filter((_, i) => i !== index))}
                  className="text-sm text-red-700 underline"
                >
                  Remove
                </button>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Box / carton type *</Label>
                <select
                  value={line.boxType}
                  onChange={(e) => updateLine(index, "boxType", e.target.value)}
                  className={selectClass}
                >
                  {BOX_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label>Size note (optional)</Label>
                <Input
                  value={line.sizeLabel}
                  onChange={(e) => updateLine(index, "sizeLabel", e.target.value)}
                  placeholder="e.g. Medium"
                  className="h-12 text-base"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-2">
                <Label>Length (in) *</Label>
                <Input
                  value={line.length}
                  onChange={(e) => updateLine(index, "length", e.target.value)}
                  inputMode="decimal"
                  className="h-12 text-base"
                />
              </div>
              <div className="space-y-2">
                <Label>Width (in) *</Label>
                <Input
                  value={line.width}
                  onChange={(e) => updateLine(index, "width", e.target.value)}
                  inputMode="decimal"
                  className="h-12 text-base"
                />
              </div>
              <div className="space-y-2">
                <Label>Height (in)</Label>
                <Input
                  value={line.height}
                  onChange={(e) => updateLine(index, "height", e.target.value)}
                  inputMode="decimal"
                  className="h-12 text-base"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Quantity (boxes) *</Label>
                <Input
                  value={line.quantity}
                  onChange={(e) => updateLine(index, "quantity", e.target.value)}
                  inputMode="numeric"
                  className="h-12 text-base"
                />
              </div>
              <div className="space-y-2">
                <Label>Rate per box (Rs.) *</Label>
                <Input
                  value={line.rate}
                  onChange={(e) => updateLine(index, "rate", e.target.value)}
                  inputMode="decimal"
                  className="h-12 text-base"
                />
              </div>
            </div>

            <p className="text-base">
              Line total: <span className="font-bold">{formatCents(lineTotal(line))}</span>
            </p>
          </div>
        ))}

        <button
          type="button"
          onClick={() => setLines((previous) => [...previous, newLine()])}
          className="inline-flex h-11 items-center rounded-md border px-5 text-base font-medium hover:bg-gray-100"
        >
          + Add another box type
        </button>
      </div>

      <div className="rounded-xl bg-gray-100 p-4 text-xl">
        Quoted total: <span className="font-bold">{formatCents(grandTotal)}</span>
      </div>

      <CostingEditor
        materials={materials}
        initialMaterials={initial?.materialLines}
        initialOthers={initial?.otherLines}
        sellingCents={grandTotal}
        totalBoxes={totalBoxes}
        outsourced={outsourced}
        errors={state.costingErrors}
      />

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

      <input type="hidden" name="items" value={JSON.stringify(lines)} />

      {state.lineErrors && state.lineErrors.length > 0 && (
        <div className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">
          {state.lineErrors.map((message) => (
            <p key={message}>{message}</p>
          ))}
        </div>
      )}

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
