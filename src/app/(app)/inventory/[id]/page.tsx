import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { StockBadge } from "@/components/stock-badge";
import { stockStatus, formatQty } from "@/lib/inventory";
import { formatCents, toCents } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import { formatOrderNumber } from "@/lib/orders";
import { archiveItem, restoreItem } from "../actions";
import { voidTransaction } from "../stock-actions";
import { ArchiveItemButton } from "../archive-item-button";
import { VoidEntry } from "./void-entry";

async function ItemDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "inventory.view")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to view inventory.
      </p>
    );
  }

  const item = await prisma.inventoryItem.findFirst({
    where: { id, factoryId: user.factoryId },
  });
  if (!item) notFound();

  const sum = await prisma.inventoryTransaction.aggregate({
    where: { itemId: item.id, factoryId: user.factoryId, voidedAt: null },
    _sum: { quantityChange: true },
  });
  const current = Number(sum._sum.quantityChange?.toString() ?? "0");
  const minimum = Number(item.minStock.toString());
  const status = stockStatus(current, minimum);

  const transactions = await prisma.inventoryTransaction.findMany({
    where: { itemId: item.id, factoryId: user.factoryId },
    orderBy: [{ txDate: "desc" }, { createdAt: "desc" }],
    take: 100,
    include: {
      createdBy: { select: { fullName: true } },
      voidedBy: { select: { fullName: true } },
      order: { select: { id: true, orderNumber: true } },
    },
  });

  const canManage = can(user.role, "inventory.manageItems");
  const canCosts = can(user.role, "inventory.viewCosts");
  const canVoid = can(user.role, "inventory.void");
  const active = !item.archivedAt;

  const buttonClass =
    "inline-flex h-12 items-center rounded-md px-6 text-base font-medium";

  return (
    <div className="space-y-6">
      <div>
        <Link href="/inventory" className="text-sm text-gray-600 underline">
          ← Back to Inventory
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold">{item.name}</h1>
          {item.archivedAt && (
            <span className="rounded-full bg-gray-200 px-3 py-1 text-sm font-medium text-gray-700">
              Archived
            </span>
          )}
        </div>
        <p className="text-gray-600">{item.category}</p>
      </div>

      <section className="rounded-xl border bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm text-gray-500">Current stock</p>
            <p className={`text-3xl font-bold ${current < 0 ? "text-red-700" : ""}`}>
              {formatQty(current, item.unit)}
            </p>
          </div>
          <StockBadge status={status} />
        </div>
        <p className="mt-3 text-gray-600">
          Minimum stock level: {minimum > 0 ? formatQty(minimum, item.unit) : "not set"}
        </p>
        {item.notes && <p className="mt-2 whitespace-pre-line text-gray-700">Notes: {item.notes}</p>}
      </section>

      {active && (
        <div className="flex flex-wrap gap-3">
          {can(user.role, "inventory.stockIn") && (
            <Link
              href={`/inventory/${item.id}/move/in`}
              className={`${buttonClass} bg-green-700 text-white hover:bg-green-800`}
            >
              + Stock In
            </Link>
          )}
          {can(user.role, "inventory.stockOut") && (
            <Link
              href={`/inventory/${item.id}/move/out`}
              className={`${buttonClass} bg-blue-600 text-white hover:bg-blue-700`}
            >
              − Stock Out
            </Link>
          )}
          {can(user.role, "inventory.adjust") && (
            <Link
              href={`/inventory/${item.id}/move/adjust`}
              className={`${buttonClass} border hover:bg-gray-100`}
            >
              Adjust Stock
            </Link>
          )}
        </div>
      )}

      {canManage && (
        <div className="flex flex-wrap gap-3">
          <Link
            href={`/inventory/${item.id}/edit`}
            className="inline-flex h-11 items-center rounded-md border px-5 text-base font-medium hover:bg-gray-100"
          >
            Edit Item
          </Link>
          {!item.archivedAt && <ArchiveItemButton action={archiveItem.bind(null, item.id)} />}
          {item.archivedAt && (
            <form action={restoreItem.bind(null, item.id)}>
              <button
                type="submit"
                className="inline-flex h-11 items-center rounded-md bg-blue-600 px-5 text-base font-medium text-white hover:bg-blue-700"
              >
                Restore Item
              </button>
            </form>
          )}
        </div>
      )}

      <section className="rounded-xl border bg-white p-4">
        <h2 className="mb-3 text-lg font-bold">Stock history</h2>

        {transactions.length === 0 ? (
          <p className="text-gray-500">No stock entries yet.</p>
        ) : (
          <div className="space-y-4">
            {transactions.map((t) => {
              const change = Number(t.quantityChange.toString());
              const voided = !!t.voidedAt;
              const label =
                t.type === "STOCK_IN"
                  ? "Stock In"
                  : t.type === "STOCK_OUT"
                  ? "Stock Out"
                  : change > 0
                  ? "Adjustment (increase)"
                  : "Adjustment (decrease)";
              const unitCostCents = t.unitCost ? toCents(t.unitCost) : null;
              const totalCostCents =
                unitCostCents !== null ? Math.round(Math.abs(change) * unitCostCents) : null;

              return (
                <div key={t.id} className="border-b pb-4 last:border-0 last:pb-0">
                  <div className={voided ? "text-gray-400 line-through" : ""}>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="font-semibold">
                        {label} · {formatDate(t.txDate)}
                      </p>
                      <p
                        className={`text-lg font-bold ${
                          voided ? "" : change > 0 ? "text-green-700" : "text-red-700"
                        }`}
                      >
                        {change > 0 ? "+" : "−"}
                        {formatQty(Math.abs(change), item.unit)}
                      </p>
                    </div>
                    {t.supplierName && <p className="text-sm">Supplier: {t.supplierName}</p>}
                    {canCosts && unitCostCents !== null && totalCostCents !== null && (
                      <p className="text-sm">
                        {formatCents(unitCostCents)} per {item.unit} · Total{" "}
                        {formatCents(totalCostCents)}
                      </p>
                    )}
                    {t.order && (
                      <p className="text-sm">
                        Used for{" "}
                        <Link href={`/orders/${t.order.id}`} className="underline">
                          {formatOrderNumber(t.order.orderNumber)}
                        </Link>
                      </p>
                    )}
                    {t.note && <p className="text-sm">Note: {t.note}</p>}
                  </div>
                  <p className="text-sm text-gray-500">Recorded by {t.createdBy.fullName}</p>
                  {voided ? (
                    <p className="text-sm font-medium text-red-700">
                      Voided by {t.voidedBy?.fullName ?? "Owner"}
                      {t.voidReason ? `: ${t.voidReason}` : ""}
                    </p>
                  ) : (
                    canVoid && <VoidEntry action={voidTransaction.bind(null, t.id)} />
                  )}
                </div>
              );
            })}
            {transactions.length === 100 && (
              <p className="text-sm text-gray-500">Showing the latest 100 entries.</p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

export default function ItemDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-gray-500">Loading item...</p>}>
      <ItemDetail params={params} />
    </Suspense>
  );
}


