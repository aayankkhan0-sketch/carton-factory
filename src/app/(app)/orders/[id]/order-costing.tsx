import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { formatCents, toCents } from "@/lib/money";
import { materialCostCents, outsourcedCostCents } from "@/lib/costing";

type Props = {
  orderId: string;
  sellingCents: number;
  totalBoxes: number;
  cancelled: boolean;
};

export async function OrderCosting({ orderId, sellingCents, totalBoxes, cancelled }: Props) {
  const user = await getCurrentUser();
  if (!user || !can(user.role, "orders.viewCosting")) return null;

  const lines = await prisma.orderCostLine.findMany({
    where: { orderId, factoryId: user.factoryId },
    orderBy: { position: "asc" },
  });

  const order = await prisma.order.findFirst({
    where: { id: orderId, factoryId: user.factoryId },
    select: { manufacturerRate: true, manufacturer: { select: { name: true } } },
  });

  const canEdit = can(user.role, "orders.editCosting") && !cancelled;
  const materials = lines.filter((l) => l.kind === "MATERIAL");
  const others = lines.filter((l) => l.kind === "OTHER");

  // Another factory makes this order: boxes × rate per box. A cancelled order has no such cost.
  const outsourcedCents =
    !cancelled && order?.manufacturer ? outsourcedCostCents(totalBoxes, order.manufacturerRate) : 0;
  const outsourcedRateCents = order?.manufacturerRate ? toCents(order.manufacturerRate.toString()) : 0;

  const materialsTotal = materials.reduce(
    (sum, l) => sum + materialCostCents(l.quantity.toString(), l.unitCost.toString()),
    0
  );
  const othersTotal = others.reduce((sum, l) => sum + toCents(l.unitCost.toString()), 0);
  const totalCost = materialsTotal + othersTotal + outsourcedCents;

  const hasAnything = lines.length > 0 || outsourcedCents > 0;
  const perBox = totalCost > 0 && totalBoxes > 0 ? Math.round(totalCost / totalBoxes) : null;
  const profit = sellingCents - totalCost;
  const profitPercent = totalCost > 0 ? (profit / totalCost) * 100 : null;

  return (
    <section className="rounded-xl border bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">Costing</h2>
        {canEdit && (
          <Link
            href={`/orders/${orderId}/costing`}
            className="inline-flex h-10 items-center rounded-md border px-4 text-sm font-medium hover:bg-gray-100"
          >
            {lines.length > 0 ? "Edit Costing" : "Add Costing"}
          </Link>
        )}
      </div>

      {!hasAnything ? (
        <p className="text-gray-500">No costing added yet.</p>
      ) : (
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
                        {Number(l.quantity.toString()).toLocaleString("en-US", {
                          maximumFractionDigits: 2,
                        })}
                        {l.unit ? ` ${l.unit}` : ""} × {formatCents(toCents(l.unitCost.toString()))}
                      </p>
                    </div>
                    <p className="font-semibold">
                      {formatCents(materialCostCents(l.quantity.toString(), l.unitCost.toString()))}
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
                    <p className="font-semibold">{formatCents(toCents(l.unitCost.toString()))}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {outsourcedCents > 0 && order?.manufacturer && (
            <div>
              <p className="mb-2 text-sm font-semibold text-gray-600">Outside manufacturing</p>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium">{order.manufacturer.name}</p>
                  <p className="text-sm text-gray-600">
                    {totalBoxes.toLocaleString("en-US")} boxes × {formatCents(outsourcedRateCents)}
                  </p>
                </div>
                <p className="font-semibold">{formatCents(outsourcedCents)}</p>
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
            {outsourcedCents > 0 && (
              <div className="flex justify-between">
                <span>Outside manufacturing</span>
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
          </div>
        </div>
      )}
    </section>
  );
}
