"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { toDateOnly } from "@/lib/dates";
import { formatCents, toCents } from "@/lib/money";
import { FLOW_STATUSES, isFlowStatus, type SimpleState } from "@/lib/orders";
import { syncManufacturingBill } from "@/lib/outsourcing";
import {
  orderSchema,
  orderFieldNames,
  parseLines,
  type OrderFormState,
  type OrderFieldName,
} from "@/validations/order";

const CHANGED_MESSAGE =
  "This order was just changed by someone else. The page has been refreshed. Please check and try again.";

function refresh(orderId: string) {
  revalidatePath("/orders");
  revalidatePath(`/orders/${orderId}`);
  revalidatePath("/production");
  revalidatePath("/suppliers", "layout");
  revalidatePath("/expenses");
}

export async function changeOrderStatus(
  orderId: string,
  _previous: SimpleState,
  formData: FormData
): Promise<SimpleState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Your session has ended. Please log in again." };
  if (!can(user.role, "orders.changeStatus")) {
    return { error: "You do not have permission to change the stage." };
  }
  if (!z.uuid().safeParse(orderId).success) return { error: "Order not found." };

  const target = String(formData.get("target") ?? "");
  const expected = String(formData.get("expected") ?? "");
  if (!isFlowStatus(target) || !isFlowStatus(expected)) {
    return { error: "Invalid stage." };
  }

  const current = await prisma.order.findFirst({
    where: { id: orderId, factoryId: user.factoryId },
    select: { status: true },
  });
  if (!current) return { error: "Order not found." };

  const from = current.status;
  if (from !== expected) {
    refresh(orderId);
    return { error: CHANGED_MESSAGE };
  }
  if (!isFlowStatus(from)) {
    return { error: "This order can no longer change stage." };
  }
  if (target === from) return { error: "The order is already at that stage." };

  const distance = Math.abs(FLOW_STATUSES.indexOf(target) - FLOW_STATUSES.indexOf(from));
  if (distance !== 1 && !can(user.role, "orders.setAnyStage")) {
    return { error: "You can only move the order one stage at a time." };
  }

  const changed = await prisma.$transaction(async (tx) => {
    const result = await tx.order.updateMany({
      where: { id: orderId, factoryId: user.factoryId, status: from },
      data: { status: target },
    });
    if (result.count === 0) return false;

    await tx.productionRecord.create({
      data: {
        factoryId: user.factoryId,
        orderId,
        fromStatus: from,
        toStatus: target,
        changedById: user.id,
      },
    });

    // If another factory makes this order, its bill follows the order's stage.
    await syncManufacturingBill(tx, user.factoryId, orderId, user.id);
    return true;
  });

  refresh(orderId);
  if (!changed) return { error: CHANGED_MESSAGE };
  return { ok: true };
}

export async function cancelOrder(
  orderId: string,
  _previous: SimpleState,
  formData: FormData
): Promise<SimpleState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Your session has ended. Please log in again." };
  if (!can(user.role, "orders.cancel")) {
    return { error: "You do not have permission to cancel orders." };
  }
  if (!z.uuid().safeParse(orderId).success) return { error: "Order not found." };

  const reason = String(formData.get("reason") ?? "").trim();
  if (reason.length < 3) {
    return { error: "Please write a reason (at least 3 letters)." };
  }
  if (reason.length > 300) {
    return { error: "The reason is too long (300 letters maximum)." };
  }

  const problem = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findFirst({
      where: { id: orderId, factoryId: user.factoryId },
      select: { status: true },
    });
    if (!order) return "Order not found.";

    const from = order.status;
    if (!isFlowStatus(from)) {
      return "This order cannot be cancelled. It is already delivered, partly delivered or cancelled.";
    }

    const result = await tx.order.updateMany({
      where: { id: orderId, factoryId: user.factoryId, status: from },
      data: { status: "CANCELLED" },
    });
    if (result.count === 0) return CHANGED_MESSAGE;

    await tx.productionRecord.create({
      data: {
        factoryId: user.factoryId,
        orderId,
        fromStatus: from,
        toStatus: "CANCELLED",
        note: reason,
        changedById: user.id,
      },
    });

    // A cancelled order has no manufacturing bill.
    await syncManufacturingBill(tx, user.factoryId, orderId, user.id);
    return null;
  });

  refresh(orderId);
  if (problem) return { error: problem };
  return { ok: true };
}

export async function updateOrder(
  orderId: string,
  _previous: OrderFormState,
  formData: FormData
): Promise<OrderFormState> {
  const user = await getCurrentUser();
  if (!user) return { message: "Your session has ended. Please log in again." };
  if (!can(user.role, "orders.edit")) {
    return { message: "You do not have permission to edit orders." };
  }
  if (!z.uuid().safeParse(orderId).success) return { message: "Order not found." };

  const values = Object.fromEntries(
    orderFieldNames.map((field) => [field, String(formData.get(field) ?? "")])
  );

  const head = orderSchema.safeParse(values);
  const { lines, errors: lineErrors } = parseLines(String(formData.get("items") ?? ""));

  if (!head.success || lineErrors.length > 0) {
    const errors: Partial<Record<OrderFieldName, string>> = {};
    if (!head.success) {
      const fieldErrors = z.flattenError(head.error).fieldErrors as Record<
        string,
        string[] | undefined
      >;
      for (const [key, messages] of Object.entries(fieldErrors)) {
        if (messages && messages[0]) errors[key as OrderFieldName] = messages[0];
      }
    }
    return { errors, lineErrors, values };
  }

  const data = head.data;

  const problem = await prisma.$transaction(async (tx) => {
    const current = await tx.order.findFirst({
      where: { id: orderId, factoryId: user.factoryId },
      select: { status: true, manufacturerId: true },
    });
    if (!current) return "Order not found.";

    const status = current.status;
    if (!isFlowStatus(status)) {
      return "This order is locked. Only the notes can be changed now.";
    }

    // Lock this order first, without changing anything yet.
    // A payment being saved at the same moment waits here.
    const locked = await tx.order.updateMany({
      where: { id: orderId, factoryId: user.factoryId, status },
      data: { status },
    });
    if (locked.count === 0) return CHANGED_MESSAGE;

    const deliveryCount = await tx.delivery.count({
      where: { orderId, factoryId: user.factoryId },
    });
    if (deliveryCount > 0) {
      return "This order has delivery records, so the box lines can no longer be changed. Only the notes can be edited.";
    }

    // A manufacturer must be an "Other factory" supplier of this factory.
    if (data.manufacturerId) {
      const manufacturer = await tx.supplier.findFirst({
        where: { id: data.manufacturerId, factoryId: user.factoryId, type: "MANUFACTURER" },
        select: { id: true, archivedAt: true },
      });
      if (!manufacturer) return "Choose a factory from your suppliers list.";
      if (manufacturer.archivedAt && manufacturer.id !== current.manufacturerId) {
        return "That factory is archived. Restore it first, or choose another.";
      }
    }

    // The new total can never be lower than what the customer has already paid on this order.
    const paidAggregate = await tx.payment.aggregate({
      where: { orderId, factoryId: user.factoryId, voidedAt: null },
      _sum: { amount: true },
    });
    const paidCents = toCents(paidAggregate._sum.amount?.toString() ?? "0");
    const newTotalCents = lines.reduce(
      (sum, l) => sum + Number(l.quantity) * toCents(l.rate),
      0
    );
    if (newTotalCents < paidCents) {
      return `The new total (${formatCents(newTotalCents)}) is less than the ${formatCents(
        paidCents
      )} already paid on this order. If a payment was a mistake, void it first.`;
    }

    // The customer is never changed here.
    await tx.order.updateMany({
      where: { id: orderId, factoryId: user.factoryId },
      data: {
        orderDate: toDateOnly(data.orderDate),
        deliveryDate: toDateOnly(data.deliveryDate),
        priority: data.priority,
        notes: data.notes || null,
        manufacturerId: data.manufacturerId || null,
        manufacturerRate: data.manufacturerId ? data.manufacturerRate : null,
      },
    });

    await tx.orderItem.deleteMany({
      where: { orderId, factoryId: user.factoryId },
    });
    await tx.orderItem.createMany({
      data: lines.map((l) => ({
        factoryId: user.factoryId,
        orderId,
        boxType: l.boxType,
        sizeLabel: l.sizeLabel || null,
        length: l.length,
        width: l.width,
        height: l.height || null,
        quantity: Number(l.quantity),
        rate: l.rate,
      })),
    });
    await tx.productionRecord.create({
      data: {
        factoryId: user.factoryId,
        orderId,
        fromStatus: status,
        toStatus: status,
        note: "Order details edited",
        changedById: user.id,
      },
    });

    // The manufacturer, rate or number of boxes may have changed, so refresh the bill.
    await syncManufacturingBill(tx, user.factoryId, orderId, user.id);
    return null;
  });

  if (problem) return { message: problem, values };

  refresh(orderId);
  redirect(`/orders/${orderId}`);
}

export async function updateOrderNotes(
  orderId: string,
  _previous: SimpleState,
  formData: FormData
): Promise<SimpleState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Your session has ended. Please log in again." };
  if (!can(user.role, "orders.edit")) {
    return { error: "You do not have permission to edit orders." };
  }
  if (!z.uuid().safeParse(orderId).success) return { error: "Order not found." };

  const notes = String(formData.get("notes") ?? "").trim();
  if (notes.length > 1000) return { error: "Notes are too long." };

  const result = await prisma.order.updateMany({
    where: { id: orderId, factoryId: user.factoryId },
    data: { notes: notes || null },
  });
  if (result.count === 0) return { error: "Order not found." };

  refresh(orderId);
  redirect(`/orders/${orderId}`);
}
