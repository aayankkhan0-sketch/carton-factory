import { formatCents, toCents } from "@/lib/money";
import { materialCostCents } from "@/lib/costing";

export type CostingLine = {
  id: string;
  kind: "MATERIAL" | "OTHER";
  name: string;
  quantity: string;
  unit: string | null;
  unitCost: string;
};

type Props = {
  lines: CostingLine[];
  sellingCents: number;
  totalBoxes: number;
  extra?: { label: string; cents: number } | null;
};

export function CostingSummary({ lines, sellingCents, totalBoxes, extra = null }: Props) {
  const extraCents = extra?.cents ?? 0;

  if (lines.length === 0 && extraCents === 0) {
    return <p className="text-gray-500">No costing added.</p>;
  }

  const materials = lines.filter((l) => l.kind === "MATERIAL");
  const others = lines.filter((l) => l.kind === "OTHER");

  const materialsTotal = materials.reduce(
    (sum, l) => sum + materialCostCents(l.quantity, l.unitCost),
    0
  );
  const othersTotal = others.reduce((sum, l) => sum + toCents(l.unitCost), 0);
  const totalCost = materialsTotal + othersTotal + extraCents;

  const perBox = totalCost > 0 && totalBoxes > 0 ? Math.round(totalCost / totalBoxes) : null;
  const profit = sellingCents - totalCost;
  const profitPercent = totalCost > 0 ? (profit / totalCost) * 100 : null;

  return (
    <div className="space-y-4">
      {materials.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-semibold text-gray-600">Materials</p>
          <div className="space-y-2">
            {materials.map((l) => (
              <div key={l.id} className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium">{l.name}</p>
                  <p className="text-sm text-gray-600">
                    {Number(l.quantity).toLocaleString("en-US", { maximumFractionDigits: 2 })}
                    {l.unit ? ` ${l.unit}` : ""} × {formatCents(toCents(l.unitCost))}
                  </p>
                </div>
                <p className="font-semibold">
                  {formatCents(materialCostCents(l.quantity, l.unitCost))}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {others.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-semibold text-gray-600">Other costs</p>
          <div className="space-y-2">
            {others.map((l) => (
              <div key={l.id} className="flex items-start justify-between gap-3">
                <p className="font-medium">{l.name}</p>
                <p className="font-semibold">{formatCents(toCents(l.unitCost))}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {extra && extraCents > 0 && (
        <div>
          <p className="mb-2 text-sm font-semibold text-gray-600">Outside manufacturing</p>
          <div className="flex items-start justify-between gap-3">
            <p className="font-medium">{extra.label}</p>
            <p className="font-semibold">{formatCents(extraCents)}</p>
          </div>
        </div>
      )}

      <div className="space-y-2 rounded-lg bg-gray-100 p-4 text-base">
        <div className="flex justify-between">
          <span>Materials</span>
          <span className="font-semibold">{formatCents(materialsTotal)}</span>
        </div>
        <div className="flex justify-between">
          <span>Other costs</span>
          <span className="font-semibold">{formatCents(othersTotal)}</span>
        </div>
        {extraCents > 0 && (
          <div className="flex justify-between">
            <span>Outside manufacturing</span>
            <span className="font-semibold">{formatCents(extraCents)}</span>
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
      </div>
    </div>
  );
}
