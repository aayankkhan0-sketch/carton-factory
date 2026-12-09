import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { formatOrderNumber } from "@/lib/orders";
import { lineTotalCents } from "@/lib/money";
import { outsourcedCostCents } from "@/lib/costing";
import { getMaterialOptions } from "@/lib/material-options";
import { updateOrderCosting } from "../../costing-actions";
import { CostingForm } from "./costing-form";

async function CostingContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "orders.editCosting")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to edit costing.
      </p>
    );
  }

  const order = await prisma.order.findFirst({
    where: { id, factoryId: user.factoryId },
    include: {
      customer: { select: { name: true } },
      manufacturer: { select: { name: true } },
      items: { select: { quantity: true, rate: true } },
      costLines: { orderBy: { position: "asc" } },
    },
  });
  if (!order) notFound();

  const backHref = `/orders/${order.id}`;

  if (order.status === "CANCELLED") {
    return (
      <div className="space-y-3">
        <p className="rounded-lg bg-yellow-50 p-4 text-yellow-800">
          This order is cancelled, so its costing can no longer be changed.
        </p>
        <Link href={backHref} className="text-gray-600 underline">
          ← Back to the order
        </Link>
      </div>
    );
  }

  const materials = await getMaterialOptions(user.factoryId, can(user.role, "inventory.viewCosts"));

  const sellingCents = order.items.reduce((s, i) => s + lineTotalCents(i.quantity, i.rate), 0);
  const totalBoxes = order.items.reduce((s, i) => s + i.quantity, 0);

  const outsourcedCents = order.manufacturer
    ? outsourcedCostCents(totalBoxes, order.manufacturerRate)
    : 0;
  const outsourced =
    order.manufacturer && outsourcedCents > 0
      ? { label: `Outside manufacturing (${order.manufacturer.name})`, cents: outsourcedCents }
      : null;

  const initialMaterials = order.costLines
    .filter((l) => l.kind === "MATERIAL")
    .map((l) => ({
      inventoryItemId: l.inventoryItemId ?? "",
      name: l.name,
      quantity: l.quantity.toString(),
      unit: l.unit ?? "",
      unitCost: l.unitCost.toString(),
    }));
  const initialOthers = order.costLines
    .filter((l) => l.kind === "OTHER")
    .map((l) => ({ name: l.name, amount: l.unitCost.toString() }));

  return (
    <div className="space-y-4">
      <p className="text-lg">
        <span className="font-semibold">{formatOrderNumber(order.orderNumber)}</span> ·{" "}
        {order.customer.name}
      </p>
      <div className="rounded-xl border bg-white p-4 md:p-6">
        <CostingForm
          action={updateOrderCosting.bind(null, order.id)}
          materials={materials}
          initialMaterials={initialMaterials}
          initialOthers={initialOthers}
          sellingCents={sellingCents}
          totalBoxes={totalBoxes}
          outsourced={outsourced}
          backHref={backHref}
        />
      </div>
    </div>
  );
}

export default function CostingPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <div className="max-w-3xl space-y-6">
      <Link href="/orders" className="text-sm text-gray-600 underline">
        ← Back to Orders
      </Link>
      <h1 className="text-2xl font-bold">Order Costing</h1>
      <Suspense fallback={<p className="text-gray-500">Loading...</p>}>
        <CostingContent params={params} />
      </Suspense>
    </div>
  );
}
