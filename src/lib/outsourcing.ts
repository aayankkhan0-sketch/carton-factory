import type { Prisma } from "@/generated/prisma/client";
import { formatOrderNumber } from "@/lib/orders";
import { formatCents, toCents } from "@/lib/money";
import { todayInKarachi, toDateOnly } from "@/lib/dates";

export const OUTSOURCING_CATEGORY = "Outside Manufacturing";

// The cartons are "received" from the other factory once the order is Ready or later.
export const RECEIVED_STATUSES = ["READY", "PARTIALLY_DELIVERED", "DELIVERED"] as const;

export function isReceived(status: string): boolean {
  return (RECEIVED_STATUSES as readonly string[]).includes(status);
}

type Tx = Prisma.TransactionClient;

// Makes the supplier's bill for this order match the order's current state.
// It is safe to call again and again: it only changes something when needed.
export async function syncManufacturingBill(
  tx: Tx,
  factoryId: string,
  orderId: string,
  userId: string
): Promise<void> {
  const order = await tx.order.findFirst({
    where: { id: orderId, factoryId },
    select: {
      orderNumber: true,
      status: true,
      manufacturerId: true,
      manufacturerRate: true,
      items: { select: { quantity: true } },
    },
  });
  if (!order) return;

  const boxes = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const rateCents = order.manufacturerRate ? toCents(order.manufacturerRate.toString()) : 0;

  const wantBill =
    !!order.manufacturerId && rateCents > 0 && boxes > 0 && isReceived(order.status);
  const amountCents = wantBill ? boxes * rateCents : 0;

  const existing = await tx.expense.findMany({
    where: { factoryId, orderId, onAccount: true, supplierId: { not: null }, voidedAt: null },
    select: { id: true, supplierId: true, amount: true },
  });

  // Keep one bill that is still correct. Void any other bill for this order.
  let keptId: string | null = null;
  for (const bill of existing) {
    const stillCorrect =
      wantBill &&
      keptId === null &&
      bill.supplierId === order.manufacturerId &&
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
        voidReason: "Updated automatically because the order changed",
      },
    });
  }

  if (!wantBill || keptId !== null || !order.manufacturerId) return;

  let category = await tx.expenseCategory.findFirst({
    where: { factoryId, name: { equals: OUTSOURCING_CATEGORY, mode: "insensitive" } },
    select: { id: true },
  });
  if (!category) {
    category = await tx.expenseCategory.create({
      data: { factoryId, name: OUTSOURCING_CATEGORY },
      select: { id: true },
    });
  }

  await tx.expense.create({
    data: {
      factoryId,
      categoryId: category.id,
      amount: (amountCents / 100).toFixed(2),
      expenseDate: toDateOnly(todayInKarachi()),
      description: `Outside manufacturing — ${formatOrderNumber(order.orderNumber)} (${boxes.toLocaleString(
        "en-US"
      )} boxes × ${formatCents(rateCents)})`,
      method: "OTHER",
      supplierId: order.manufacturerId,
      orderId,
      onAccount: true,
      createdById: userId,
    },
  });
}
