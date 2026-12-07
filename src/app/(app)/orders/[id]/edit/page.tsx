import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { isFlowStatus, formatOrderNumber } from "@/lib/orders";
import { dateKey } from "@/lib/dates";
import { OrderForm } from "../../order-form";
import { NotesForm } from "../../notes-form";
import { updateOrder, updateOrderNotes } from "../../manage-actions";

async function EditContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "orders.edit")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to edit orders.
      </p>
    );
  }

  const order = await prisma.order.findFirst({
    where: { id, factoryId: user.factoryId },
    include: {
      customer: { select: { id: true, name: true, companyName: true } },
      items: { orderBy: [{ boxType: "asc" }, { sizeLabel: "asc" }] },
      _count: { select: { deliveries: true } },
    },
  });
  if (!order) notFound();

  const backHref = `/orders/${order.id}`;

  if (!isFlowStatus(order.status) || order._count.deliveries > 0) {
    return (
      <div className="space-y-4">
        <p className="rounded-lg bg-yellow-50 p-4 text-yellow-800">
          This order is locked because it has been cancelled or has delivery records. Only the
          notes can be changed.
        </p>
        <div className="rounded-xl border bg-white p-4 md:p-6">
          <NotesForm
            action={updateOrderNotes.bind(null, order.id)}
            initialNotes={order.notes ?? ""}
            backHref={backHref}
          />
        </div>
      </div>
    );
  }

  const manufacturers = await prisma.supplier.findMany({
    where: {
      factoryId: user.factoryId,
      type: "MANUFACTURER",
      OR: [{ archivedAt: null }, ...(order.manufacturerId ? [{ id: order.manufacturerId }] : [])],
    },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
    take: 300,
  });

  return (
    <div className="rounded-xl border bg-white p-4 md:p-6">
      <OrderForm
        action={updateOrder.bind(null, order.id)}
        customers={[order.customer]}
        manufacturers={manufacturers}
        lockCustomer
        submitLabel="Save Changes"
        cancelHref={backHref}
        initial={{
          customerId: order.customer.id,
          orderDate: dateKey(order.orderDate),
          deliveryDate: dateKey(order.deliveryDate),
          priority: order.priority,
          notes: order.notes ?? "",
          manufacturerId: order.manufacturerId ?? "",
          manufacturerRate: order.manufacturerRate ? order.manufacturerRate.toString() : "",
          lines: order.items.map((i) => ({
            boxType: i.boxType,
            sizeLabel: i.sizeLabel ?? "",
            length: i.length.toString(),
            width: i.width.toString(),
            height: i.height ? i.height.toString() : "",
            quantity: String(i.quantity),
            rate: i.rate.toString(),
          })),
        }}
      />
    </div>
  );
}

async function Heading({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return <h1 className="text-2xl font-bold">Edit Order</h1>;
  const user = await getCurrentUser();
  if (!user) return null;
  const order = await prisma.order.findFirst({
    where: { id, factoryId: user.factoryId },
    select: { orderNumber: true },
  });
  return (
    <h1 className="text-2xl font-bold">
      Edit {order ? formatOrderNumber(order.orderNumber) : "Order"}
    </h1>
  );
}

export default function EditOrderPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <div className="max-w-3xl space-y-6">
      <Link href="/orders" className="text-sm text-gray-600 underline">
        ← Back to Orders
      </Link>
      <Suspense fallback={<h1 className="text-2xl font-bold">Edit Order</h1>}>
        <Heading params={params} />
      </Suspense>
      <Suspense fallback={<p className="text-gray-500">Loading...</p>}>
        <EditContent params={params} />
      </Suspense>
    </div>
  );
}
