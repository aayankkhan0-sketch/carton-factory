import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can, type Permission } from "@/lib/permissions";
import { formatQty } from "@/lib/inventory";
import { formatOrderNumber } from "@/lib/orders";
import { SUPPLIER_TYPE_LABELS } from "@/lib/supplier-types";
import { todayInKarachi } from "@/lib/dates";
import { isStockKind } from "@/validations/stock";
import { recordStockIn, recordStockOut, recordAdjustment } from "../../../stock-actions";
import { StockForm } from "../../stock-form";

type Params = Promise<{ id: string; kind: string }>;

const titles = { in: "Stock In", out: "Stock Out", adjust: "Adjust Stock" } as const;

async function MoveContent({ params }: { params: Params }) {
  const { id, kind } = await params;
  if (!z.uuid().safeParse(id).success || !isStockKind(kind)) notFound();

  const user = await getCurrentUser();
  if (!user) return null;

  const permission: Permission =
    kind === "in" ? "inventory.stockIn" : kind === "out" ? "inventory.stockOut" : "inventory.adjust";
  if (!can(user.role, permission)) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to do this.
      </p>
    );
  }

  const item = await prisma.inventoryItem.findFirst({
    where: { id, factoryId: user.factoryId },
  });
  if (!item) notFound();

  const backHref = `/inventory/${item.id}`;

  if (item.archivedAt) {
    return (
      <div className="space-y-3">
        <p className="rounded-lg bg-yellow-50 p-4 text-yellow-800">
          This item is archived. Restore it before recording stock.
        </p>
        <Link href={backHref} className="text-gray-600 underline">
          ← Back to the item
        </Link>
      </div>
    );
  }

  const sum = await prisma.inventoryTransaction.aggregate({
    where: { itemId: item.id, factoryId: user.factoryId, voidedAt: null },
    _sum: { quantityChange: true },
  });
  const current = Number(sum._sum.quantityChange?.toString() ?? "0");

  let orders: { id: string; label: string }[] = [];
  if (kind === "out") {
    const rows = await prisma.order.findMany({
      where: {
        factoryId: user.factoryId,
        status: { notIn: ["DELIVERED", "CANCELLED"] },
      },
      orderBy: { orderNumber: "desc" },
      take: 100,
      select: { id: true, orderNumber: true, customer: { select: { name: true } } },
    });
    orders = rows.map((o) => ({
      id: o.id,
      label: `${formatOrderNumber(o.orderNumber)} — ${o.customer.name}`,
    }));
  }

  let suppliers: { id: string; name: string; typeLabel: string }[] = [];
  if (kind === "in") {
    const rows = await prisma.supplier.findMany({
      where: { factoryId: user.factoryId, archivedAt: null },
      orderBy: { name: "asc" },
      select: { id: true, name: true, type: true },
      take: 300,
    });
    suppliers = rows.map((s) => ({
      id: s.id,
      name: s.name,
      typeLabel: SUPPLIER_TYPE_LABELS[s.type],
    }));
  }

  const action =
    kind === "in"
      ? recordStockIn.bind(null, item.id)
      : kind === "out"
      ? recordStockOut.bind(null, item.id)
      : recordAdjustment.bind(null, item.id);

  return (
    <div className="space-y-4">
      <p className="text-lg font-semibold">{item.name}</p>
      <div className="rounded-xl border bg-white p-4 md:p-6">
        <StockForm
          action={action}
          mode={kind}
          unit={item.unit}
          currentLabel={formatQty(current, item.unit)}
          canViewCosts={can(user.role, "inventory.viewCosts")}
          orders={orders}
          suppliers={suppliers}
          defaultDate={todayInKarachi()}
          backHref={backHref}
        />
      </div>
    </div>
  );
}

async function Heading({ params }: { params: Params }) {
  const { kind } = await params;
  return <h1 className="text-2xl font-bold">{isStockKind(kind) ? titles[kind] : "Stock"}</h1>;
}

export default function MovePage({ params }: { params: Params }) {
  return (
    <div className="max-w-2xl space-y-6">
      <Suspense fallback={<h1 className="text-2xl font-bold">Stock</h1>}>
        <Heading params={params} />
      </Suspense>
      <Suspense fallback={<p className="text-gray-500">Loading...</p>}>
        <MoveContent params={params} />
      </Suspense>
    </div>
  );
}

