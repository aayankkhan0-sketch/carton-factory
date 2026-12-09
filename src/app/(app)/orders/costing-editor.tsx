"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatCents, toCents } from "@/lib/money";
import {
  materialCostCents,
  suggestedSellingCents,
  type MaterialOption,
} from "@/lib/costing";

export type MaterialLineState = {
  inventoryItemId: string;
  name: string;
  quantity: string;
  unit: string;
  unitCost: string;
};

export type OtherLineState = {
  name: string;
  amount: string;
};

// Added automatically when another factory makes the order.
export type OutsourcedCost = { label: string; cents: number };

type Props = {
  materials: MaterialOption[];
  initialMaterials?: MaterialLineState[];
  initialOthers?: OtherLineState[];
  sellingCents: number;
  totalBoxes: number;
  outsourced?: OutsourcedCost | null;
  errors?: string[];
};

const NUMBER = /^\d+(\.\d{1,2})?$/;

const emptyMaterial = (): MaterialLineState => ({
  inventoryItemId: "",
  name: "",
  quantity: "",
  unit: "",
  unitCost: "",
});

const emptyOther = (): OtherLineState => ({ name: "", amount: "" });

function materialCents(line: MaterialLineState): number {
  if (!NUMBER.test(line.quantity) || !NUMBER.test(line.unitCost)) return 0;
  return materialCostCents(line.quantity, line.unitCost);
}

function otherCents(line: OtherLineState): number {
  return NUMBER.test(line.amount) ? toCents(line.amount) : 0;
}

const selectClass =
  "h-12 w-full rounded-md border border-input bg-transparent px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-blue-600";

export function CostingEditor({
  materials,
  initialMaterials,
  initialOthers,
  sellingCents,
  totalBoxes,
  outsourced = null,
  errors,
}: Props) {
  const [materialLines, setMaterialLines] = useState<MaterialLineState[]>(initialMaterials ?? []);
  const [otherLines, setOtherLines] = useState<OtherLineState[]>(initialOthers ?? []);
  const [wanted, setWanted] = useState("");

  function updateMaterial(index: number, changes: Partial<MaterialLineState>) {
    setMaterialLines((previous) =>
      previous.map((line, i) => (i === index ? { ...line, ...changes } : line))
    );
  }

  function pickMaterial(index: number, id: string) {
    const option = materials.find((m) => m.id === id);
    if (!option) {
      updateMaterial(index, { inventoryItemId: "" });
      return;
    }
    setMaterialLines((previous) =>
      previous.map((line, i) =>
        i === index
          ? {
              ...line,
              inventoryItemId: option.id,
              name: option.name,
              unit: option.unit,
              unitCost: option.latestCost ?? line.unitCost,
            }
          : line
      )
    );
  }

  function updateOther(index: number, changes: Partial<OtherLineState>) {
    setOtherLines((previous) =>
      previous.map((line, i) => (i === index ? { ...line, ...changes } : line))
    );
  }

  const materialsTotal = materialLines.reduce((sum, line) => sum + materialCents(line), 0);
  const othersTotal = otherLines.reduce((sum, line) => sum + otherCents(line), 0);
  const outsourcedCents = outsourced?.cents ?? 0;
  const totalCost = materialsTotal + othersTotal + outsourcedCents;

  const perBox = totalCost > 0 && totalBoxes > 0 ? Math.round(totalCost / totalBoxes) : null;
  const profit = sellingCents - totalCost;
  const profitPercent = totalCost > 0 ? (profit / totalCost) * 100 : null;

  const wantedNumber = NUMBER.test(wanted) ? Number(wanted) : null;
  const suggested =
    wantedNumber !== null && totalCost > 0 ? suggestedSellingCents(totalCost, wantedNumber) : null;
  const suggestedPerBox =
    suggested !== null && totalBoxes > 0 ? Math.round(suggested / totalBoxes) : null;

  const materialsJson = JSON.stringify(
    materialLines.filter((l) => l.name.trim() || l.quantity.trim() || l.unitCost.trim())
  );
  const othersJson = JSON.stringify(
    otherLines.filter((l) => l.name.trim() || l.amount.trim())
  );

  return (
    <section className="space-y-4 rounded-xl border border-blue-200 bg-blue-50/40 p-4">
      <div>
        <h2 className="text-lg font-bold">Costing (optional)</h2>
        <p className="text-sm text-gray-600">
          Add the materials this order will use and other costs. The software works out the total
          cost, the cost per box and the profit.
        </p>
      </div>

      <input type="hidden" name="materials" value={materialsJson} />
      <input type="hidden" name="others" value={othersJson} />

      <datalist id="cost-units">
        <option value="kg" />
        <option value="rolls" />
        <option value="sheets" />
        <option value="pieces" />
        <option value="litres" />
      </datalist>

      <div className="space-y-3">
        <h3 className="font-semibold">Materials</h3>

        {materialLines.map((line, index) => (
          <div key={index} className="space-y-3 rounded-xl border bg-white p-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold">Material {index + 1}</p>
              <button
                type="button"
                onClick={() => setMaterialLines((previous) => previous.filter((_, i) => i !== index))}
                className="text-sm text-red-700 underline"
              >
                Remove
              </button>
            </div>

            <div className="space-y-2">
              <Label>Pick from Inventory (optional)</Label>
              <select
                value={line.inventoryItemId}
                onChange={(e) => pickMaterial(index, e.target.value)}
                className={selectClass}
              >
                <option value="">Type a material name instead</option>
                {materials.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.unit})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <Label>Material name *</Label>
              <Input
                value={line.name}
                onChange={(e) => updateMaterial(index, { name: e.target.value })}
                placeholder="e.g. 5-ply kraft roll, 120 GSM"
                className="h-12 text-base"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-2">
                <Label>Quantity *</Label>
                <Input
                  value={line.quantity}
                  onChange={(e) => updateMaterial(index, { quantity: e.target.value })}
                  inputMode="decimal"
                  className="h-12 text-base"
                />
              </div>
              <div className="space-y-2">
                <Label>Unit</Label>
                <Input
                  value={line.unit}
                  onChange={(e) => updateMaterial(index, { unit: e.target.value })}
                  list="cost-units"
                  placeholder="kg"
                  className="h-12 text-base"
                />
              </div>
              <div className="space-y-2">
                <Label>Cost per unit (Rs.) *</Label>
                <Input
                  value={line.unitCost}
                  onChange={(e) => updateMaterial(index, { unitCost: e.target.value })}
                  inputMode="decimal"
                  className="h-12 text-base"
                />
              </div>
            </div>

            <p className="text-base">
              Material cost: <span className="font-bold">{formatCents(materialCents(line))}</span>
            </p>
          </div>
        ))}

        <button
          type="button"
          onClick={() => setMaterialLines((previous) => [...previous, emptyMaterial()])}
          className="inline-flex h-11 items-center rounded-md border bg-white px-5 text-base font-medium hover:bg-gray-100"
        >
          + Add material
        </button>
      </div>

      <div className="space-y-3">
        <h3 className="font-semibold">Other costs (labour, die, transport...)</h3>

        {otherLines.map((line, index) => (
          <div key={index} className="space-y-3 rounded-xl border bg-white p-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold">Other cost {index + 1}</p>
              <button
                type="button"
                onClick={() => setOtherLines((previous) => previous.filter((_, i) => i !== index))}
                className="text-sm text-red-700 underline"
              >
                Remove
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Name *</Label>
                <Input
                  value={line.name}
                  onChange={(e) => updateOther(index, { name: e.target.value })}
                  placeholder="e.g. Labour"
                  className="h-12 text-base"
                />
              </div>
              <div className="space-y-2">
                <Label>Amount (Rs.) *</Label>
                <Input
                  value={line.amount}
                  onChange={(e) => updateOther(index, { amount: e.target.value })}
                  inputMode="decimal"
                  className="h-12 text-base"
                />
              </div>
            </div>
          </div>
        ))}

        <button
          type="button"
          onClick={() => setOtherLines((previous) => [...previous, emptyOther()])}
          className="inline-flex h-11 items-center rounded-md border bg-white px-5 text-base font-medium hover:bg-gray-100"
        >
          + Add other cost
        </button>
      </div>

      <div className="space-y-2 rounded-xl bg-white p-4 text-base">
        <div className="flex justify-between">
          <span>Materials</span>
          <span className="font-semibold">{formatCents(materialsTotal)}</span>
        </div>
        <div className="flex justify-between">
          <span>Other costs</span>
          <span className="font-semibold">{formatCents(othersTotal)}</span>
        </div>
        {outsourced && outsourcedCents > 0 && (
          <div className="flex justify-between">
            <span>{outsourced.label}</span>
            <span className="font-semibold">{formatCents(outsourcedCents)}</span>
          </div>
        )}
        <div className="flex justify-between border-t pt-2 text-lg">
          <span className="font-bold">Total cost</span>
          <span className="font-bold">{formatCents(totalCost)}</span>
        </div>
        {perBox !== null && (
          <div className="flex justify-between">
            <span>Cost per box (average of {totalBoxes.toLocaleString("en-US")} boxes)</span>
            <span className="font-semibold">{formatCents(perBox)}</span>
          </div>
        )}
        <div className="flex justify-between">
          <span>Selling total</span>
          <span className="font-semibold">{formatCents(sellingCents)}</span>
        </div>
        {totalCost > 0 && (
          <div
            className={`flex justify-between border-t pt-2 text-lg ${
              profit < 0 ? "text-red-700" : "text-green-700"
            }`}
          >
            <span className="font-bold">{profit < 0 ? "Loss" : "Profit"}</span>
            <span className="font-bold">
              {formatCents(Math.abs(profit))}
              {profitPercent !== null && ` (${Math.abs(profitPercent).toFixed(1)}% on cost)`}
            </span>
          </div>
        )}
        {outsourced && outsourcedCents > 0 && (
          <p className="text-sm text-gray-500">
            The outside manufacturing cost is added automatically from the &quot;Made by&quot; section
            of the order.
          </p>
        )}
      </div>

      {totalCost > 0 && (
        <div className="space-y-2 rounded-xl bg-white p-4">
          <Label htmlFor="wanted">Price helper: what profit % do you want on the cost?</Label>
          <Input
            id="wanted"
            value={wanted}
            onChange={(e) => setWanted(e.target.value)}
            inputMode="decimal"
            placeholder="e.g. 20"
            className="h-12 max-w-xs text-base"
          />
          {suggested !== null && (
            <p className="text-base">
              To make {wanted}% profit, sell for{" "}
              <span className="font-bold">{formatCents(suggested)}</span>
              {suggestedPerBox !== null && (
                <>
                  , about <span className="font-bold">{formatCents(suggestedPerBox)}</span> per box
                </>
              )}
              . Type the final rate you choose in the box lines above.
            </p>
          )}
        </div>
      )}

      {errors && errors.length > 0 && (
        <div className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">
          {errors.map((message) => (
            <p key={message}>{message}</p>
          ))}
        </div>
      )}
    </section>
  );
}
