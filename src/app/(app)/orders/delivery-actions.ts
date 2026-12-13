"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { dateKey, toDateOnly, todayInKarachi } from "@/lib/dates";
import { parseTransport, syncFreightBill } from "@/lib/challans";
import type { SimpleState } from "@/lib/orders";

const CHANGED_MESSAGE =
  "This order was just changed by someone else. The page has been refreshed. Please check and try again.";

function refresh(orderId: string) {
  revalidatePath("/orders");
  revalidatePath(`/orders/${orderId}`);
  revalidatePath(`/orders/${orderId}/deliver`);
  revalidatePath("/production");
  revalidatePath("/challans", "layout");
  revalidatePath("/suppliers", "layout");
  revalidatePath("/expenses");
}

function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export async function recordDelivery(
  orderId: string,
  _previous: SimpleState,
  formData: FormData
): Promise<SimpleState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Your session has ended. Please log in again." };
  if (!can(user.role, "orders.deliver")) {
    return { error: "You do not have permission to record deliveries." };
  }
  if (!z.uuid().safeParse(orderId).success) return { error: "Order not found." };

  const deliveryDate = String(formData.get("deliveryDate") ?? "");
  const notes = String(formData.get("notes") ?? "").trim();

  if (!isRealDate(deliveryDate)) return { error: "Choose a valid delivery date." };
  if (deliveryDate > todayInKarachi()) {
    return { error: "The delivery date cannot be in the future." };
  }
  if (notes.length > 500) return { error: "Notes are too long (500 letters maximum)." };

  const transport = parseTransport({
    driverId: String(formData.get("driverId") ?? ""),
    vehicleNumber: String(formData.get("vehicleNumber") ?? ""),
    freight: String(formData.get("freight") ?? ""),
  });
  if (!transport.data) return { error: transport.error ?? "Check the transport details." };
  const { driverId, vehicleNumber, freight } = transport.data;

  const result = await prisma.$transaction(
    async (tx): Promise<SimpleState & { deliveryId?: string }> => {
      const order = await tx.order.findFirst({
        where: { id: orderId, factoryId: user.factoryId },
        select: {
          status: true,
          orderDate: true,
          items: { select: { id: true, quantity: true, boxType: true, sizeLabel: true } },
        },
      });
      if (!order) return { error: "Order not found." };

      if (order.status !== "READY" && order.status !== "PARTIALLY_DELIVERED") {
        return {
          error:
            "Deliveries can only be recorded for orders that are Ready or Partially Delivered.",
        };
      }
      if (deliveryDate < dateKey(order.orderDate)) {
        return { error: "The delivery date cannot be before the order date." };
      }

      if (driverId) {
        const driver = await tx.supplier.findFirst({
          where: { id: driverId, factoryId: user.factoryId, type: "DRIVER", archivedAt: null },
          select: { id: true },
        });
        if (!driver) {
          return {
            error:
              "Choose a driver from your suppliers list (supplier type: Driver / transporter).",
          };
        }
      }

      // Lock this order's row. A second person recording at the same moment waits here,
      // so two people can never deliver the same boxes twice.
      const locked = await tx.order.updateMany({
        where: { id: orderId, factoryId: user.factoryId, status: order.status },
        data: { status: order.status },
      });
      if (locked.count === 0) return { error: CHANGED_MESSAGE };

      const already = await tx.deliveryItem.findMany({
        where: { delivery: { orderId, voidedAt: null } },
        select: { orderItemId: true, quantity: true },
      });
      const deliveredMap = new Map<string, number>();
      for (const row of already) {
        deliveredMap.set(row.orderItemId, (deliveredMap.get(row.orderItemId) ?? 0) + row.quantity);
      }

      const entries: { orderItemId: string; quantity: number }[] = [];
      for (const item of order.items) {
        const raw = String(formData.get(`qty_${item.id}`) ?? "").trim();
        if (raw === "") continue;
        if (!/^\d{1,9}$/.test(raw)) return { error: "Quantities must be whole numbers." };

        const quantity = Number(raw);
        if (quantity === 0) continue;

        const remaining = item.quantity - (deliveredMap.get(item.id) ?? 0);
        if (quantity > remaining) {
          const label = item.sizeLabel ? `${item.boxType} (${item.sizeLabel})` : item.boxType;
          return {
            error: `${label}: you can deliver at most ${remaining.toLocaleString("en-US")} more boxes.`,
          };
        }
        entries.push({ orderItemId: item.id, quantity });
      }

      if (entries.length === 0) {
        return { error: "Enter a quantity for at least one box type." };
      }

      const factory = await tx.factory.update({
        where: { id: user.factoryId },
        data: { nextChallanNumber: { increment: 1 } },
        select: { nextChallanNumber: true },
      });

      const delivery = await tx.delivery.create({
        data: {
          factoryId: user.factoryId,
          orderId,
          deliveryDate: toDateOnly(deliveryDate),
          notes: notes || null,
          challanNumber: factory.nextChallanNumber - 1,
          driverId: driverId || null,
          vehicleNumber: vehicleNumber || null,
          freight: freight ? Number(freight).toFixed(2) : null,
          createdById: user.id,
          items: {
            create: entries.map((e) => ({
              factoryId: user.factoryId,
              orderItemId: e.orderItemId,
              quantity: e.quantity,
            })),
          },
        },
        select: { id: true },
      });

      const allDone = order.items.every((item) => {
        const now =
          (deliveredMap.get(item.id) ?? 0) +
          (entries.find((e) => e.orderItemId === item.id)?.quantity ?? 0);
        return now >= item.quantity;
      });
      const newStatus = allDone ? "DELIVERED" : "PARTIALLY_DELIVERED";
      const totalBoxes = entries.reduce((sum, e) => sum + e.quantity, 0);

      await tx.order.updateMany({
        where: { id: orderId, factoryId: user.factoryId },
        data: { status: newStatus },
      });
      await tx.productionRecord.create({
        data: {
          factoryId: user.factoryId,
          orderId,
          fromStatus: order.status,
          toStatus: newStatus,
          note: `Delivery recorded: ${totalBoxes.toLocaleString("en-US")} boxes`,
          changedById: user.id,
        },
      });

      // The driver's freight becomes a bill in the driver's khata.
      await syncFreightBill(tx, user.factoryId, delivery.id, user.id);

      return { ok: true, deliveryId: delivery.id };
    }
  );

  refresh(orderId);
  if (result.error || !result.deliveryId) return { error: result.error ?? "Could not save." };
  redirect(`/challans/${result.deliveryId}`);
}

export async function voidDelivery(
  deliveryId: string,
  _previous: SimpleState,
  formData: FormData
): Promise<SimpleState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Your session has ended. Please log in again." };
  if (!can(user.role, "orders.voidDelivery")) {
    return { error: "Only the Owner can void a delivery." };
  }
  if (!z.uuid().safeParse(deliveryId).success) return { error: "Delivery not found." };

  const reason = String(formData.get("reason") ?? "").trim();
  if (reason.length < 3) return { error: "Please write a reason (at least 3 letters)." };
  if (reason.length > 300) return { error: "The reason is too long (300 letters maximum)." };

  const result = await prisma.$transaction(
    async (tx): Promise<SimpleState & { orderId?: string }> => {
      const delivery = await tx.delivery.findFirst({
        where: { id: deliveryId, factoryId: user.factoryId },
        select: { id: true, orderId: true, voidedAt: true },
      });
      if (!delivery) return { error: "Delivery not found." };
      if (delivery.voidedAt) return { error: "This delivery is already voided." };

      const order = await tx.order.findFirst({
        where: { id: delivery.orderId, factoryId: user.factoryId },
        select: { status: true, items: { select: { id: true, quantity: true } } },
      });
      if (!order) return { error: "Order not found." };
      if (order.status === "CANCELLED") {
        return { error: "A cancelled order cannot be changed." };
      }

      const locked = await tx.order.updateMany({
        where: { id: delivery.orderId, factoryId: user.factoryId, status: order.status },
        data: { status: order.status },
      });
      if (locked.count === 0) return { error: CHANGED_MESSAGE };

      const voided = await tx.delivery.updateMany({
        where: { id: delivery.id, factoryId: user.factoryId, voidedAt: null },
        data: { voidedAt: new Date(), voidedById: user.id, voidReason: reason },
      });
      if (voided.count === 0) return { error: "This delivery is already voided." };

      const remainingRows = await tx.deliveryItem.findMany({
        where: { delivery: { orderId: delivery.orderId, voidedAt: null } },
        select: { orderItemId: true, quantity: true },
      });
      const deliveredMap = new Map<string, number>();
      for (const row of remainingRows) {
        deliveredMap.set(row.orderItemId, (deliveredMap.get(row.orderItemId) ?? 0) + row.quantity);
      }

      const anyDelivered = remainingRows.length > 0;
      const allDone = order.items.every((i) => (deliveredMap.get(i.id) ?? 0) >= i.quantity);
      const newStatus = !anyDelivered ? "READY" : allDone ? "DELIVERED" : "PARTIALLY_DELIVERED";

      await tx.order.updateMany({
        where: { id: delivery.orderId, factoryId: user.factoryId },
        data: { status: newStatus },
      });
      await tx.productionRecord.create({
        data: {
          factoryId: user.factoryId,
          orderId: delivery.orderId,
          fromStatus: order.status,
          toStatus: newStatus,
          note: `Delivery voided: ${reason}`,
          changedById: user.id,
        },
      });

      // A voided delivery has no freight bill.
      await syncFreightBill(tx, user.factoryId, delivery.id, user.id);

      return { ok: true, orderId: delivery.orderId };
    }
  );

  if (result.orderId) refresh(result.orderId);
  if (result.error) return { error: result.error };
  return { ok: true };
}
