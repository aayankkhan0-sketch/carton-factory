import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { formatOrderNumber } from "@/lib/orders";
import { dateKey, todayInKarachi } from "@/lib/dates";
import { recordDelivery } from "../../delivery-actions";
import { DeliveryForm, type DeliveryRow } from "./delivery-form";

async function DeliverContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "orders.deliver")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to record deliveries.
      </p>
    );
  }

  const order = await prisma.order.findFirst({
    where: { id, factoryId: user.factoryId },
    include: {
      customer: { select: { name: true } },
      items: { orderBy: [{ boxType: "asc" }, { sizeLabel: "asc" }] },
    },
  });
  if (!order) notFound();

  const backHref = `/orders/${order.id}`;

  if (order.status !== "READY" && order.status !== "PARTIALLY_DELIVERED") {
    return (
      <div className="space-y-3">
        <p className="rounded-lg bg-yellow-50 p-4 text-yellow-800">
          Deliveries can only be recorded when the order is Ready or Partially Delivered.
        </p>
        <Link href={backHref} className="text-gray-600 underline">
          ← Back to the order
        </Link>
      </div>
    );
  }

  const delivered = await prisma.deliveryItem.findMany({
    where: { delivery: { orderId: order.id, voidedAt: null } },
    select: { orderItemId: true, quantity: true },
  });
  const deliveredMap = new Map<string, number>();
  for (const row of delivered) {
    deliveredMap.set(row.orderItemId, (deliveredMap.get(row.orderItemId) ?? 0) + row.quantity);
  }

  const rows: DeliveryRow[] = order.items.map((item) => {
    const done = deliveredMap.get(item.id) ?? 0;
    return {
      id: item.id,
      label: item.sizeLabel ? `${item.boxType} — ${item.sizeLabel}` : item.boxType,
      size: `${item.length.toString()} × ${item.width.toString()}${
        item.height ? ` × ${item.height.toString()}` : ""
      } in`,
      ordered: item.quantity,
      delivered: done,
      remaining: Math.max(item.quantity - done, 0),
    };
  });

  const drivers = await prisma.supplier.findMany({
    where: { factoryId: user.factoryId, type: "DRIVER", archivedAt: null },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
    take: 300,
  });

  const today = todayInKarachi();

  return (
    <div className="space-y-4">
      <p className="text-lg">
        <span className="font-semibold">{formatOrderNumber(order.orderNumber)}</span> ·{" "}
        {order.customer.name}
      </p>
      <div className="rounded-xl border bg-white p-4 md:p-6">
        <DeliveryForm
          action={recordDelivery.bind(null, order.id)}
          rows={rows}
          drivers={drivers}
          defaultDate={today}
          minDate={dateKey(order.orderDate)}
          maxDate={today}
          backHref={backHref}
        />
      </div>
    </div>
  );
}

export default function DeliverPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <div className="max-w-3xl space-y-6">
      <Link href="/orders" className="text-sm text-gray-600 underline">
        ← Back to Orders
      </Link>
      <h1 className="text-2xl font-bold">Record Delivery</h1>
      <Suspense fallback={<p className="text-gray-500">Loading...</p>}>
        <DeliverContent params={params} />
      </Suspense>
    </div>
  );
}
