import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { toCents } from "@/lib/money";
import { formatOrderNumber } from "@/lib/orders";

export function formatChallanNumber(challanNumber: number | null): string {
  return challanNumber === null ? "—" : "CH-" + String(challanNumber).padStart(4, "0");
}

export type TransportInput = { driverId: string; vehicleNumber: string; freight: string };

// Checks the driver / vehicle / freight fields. Used by "Record Delivery" and "Edit transport".
export function parseTransport(raw: TransportInput): { error?: string; data?: TransportInput } {
  const driverId = raw.driverId.trim();
  const vehicleNumber = raw.vehicleNumber.trim();
  const freight = raw.freight.trim();

  if (driverId !== "" && !z.uuid().safeParse(driverId).success) {
    return { error: "Choose a valid driver." };
  }
  if (vehicleNumber.length > 20) {
    return { error: "The vehicle number is too long (20 characters maximum)." };
  }
  if (freight !== "") {
    if (!/^\d+(\.\d{1,2})?$/.test(freight)) {
      return { error: "Freight must be a number (up to 2 decimals)." };
    }
    if (Number(freight) <= 0 || Number(freight) > 1_000_000) {
      return { error: "Freight must be above 0 and at most Rs. 1,000,000." };
    }
    if (driverId === "") {
      return { error: "Choose the driver this freight is for, or clear the freight." };
    }
  }

  return { data: { driverId, vehicleNumber, freight } };
}

export const FREIGHT_CATEGORY = "Transport";

type Tx = Prisma.TransactionClient;

// Makes the driver's bill for this delivery match the delivery's current state.
// Safe to call again and again: it only changes something when needed.
export async function syncFreightBill(
  tx: Tx,
  factoryId: string,
  deliveryId: string,
  userId: string
): Promise<void> {
  const delivery = await tx.delivery.findFirst({
    where: { id: deliveryId, factoryId },
    select: {
      challanNumber: true,
      driverId: true,
      freight: true,
      voidedAt: true,
      deliveryDate: true,
      order: { select: { orderNumber: true } },
    },
  });
  if (!delivery) return;

  const wantBill = !delivery.voidedAt && !!delivery.driverId && !!delivery.freight;
  const amountCents = wantBill && delivery.freight ? toCents(delivery.freight.toString()) : 0;

  const existing = await tx.expense.findMany({
    where: { factoryId, deliveryId, onAccount: true, supplierId: { not: null }, voidedAt: null },
    select: { id: true, supplierId: true, amount: true },
  });

  // Keep one bill that is still correct. Void any other bill for this delivery.
  let keptId: string | null = null;
  for (const bill of existing) {
    const stillCorrect =
      wantBill &&
      keptId === null &&
      bill.supplierId === delivery.driverId &&
      toCents(bill.amount.toString()) === amountCents;

    if (stillCorrect) {
      keptId = bill.id;
      continue;
    }

    await tx.expense.update({
      where: { id: bill.id },
      data: {
        voidedAt: new Date(),
        voidedById: userId,
        voidReason: "Updated automatically because the challan changed",
      },
    });
  }

  if (!wantBill || keptId !== null || !delivery.driverId || amountCents <= 0) return;

  let category = await tx.expenseCategory.findFirst({
    where: { factoryId, name: { equals: FREIGHT_CATEGORY, mode: "insensitive" } },
    select: { id: true },
  });
  if (!category) {
    category = await tx.expenseCategory.create({
      data: { factoryId, name: FREIGHT_CATEGORY },
      select: { id: true },
    });
  }

  await tx.expense.create({
    data: {
      factoryId,
      categoryId: category.id,
      amount: (amountCents / 100).toFixed(2),
      expenseDate: delivery.deliveryDate,
      description: `Freight — Challan ${formatChallanNumber(
        delivery.challanNumber
      )} (${formatOrderNumber(delivery.order.orderNumber)})`,
      method: "OTHER",
      supplierId: delivery.driverId,
      deliveryId,
      onAccount: true,
      createdById: userId,
    },
  });
}
