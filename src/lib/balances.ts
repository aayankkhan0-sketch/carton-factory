import { prisma } from "@/lib/prisma";
import { lineTotalCents, toCents } from "@/lib/money";

export type OpenOrder = {
  id: string;
  orderNumber: number;
  customerId: string;
  totalCents: number;
  paidCents: number;
  balanceCents: number;
};

// Orders (not cancelled) that still have money owed on them.
export async function getOpenOrders(factoryId: string): Promise<OpenOrder[]> {
  const orders = await prisma.order.findMany({
    where: { factoryId, status: { not: "CANCELLED" } },
    orderBy: { orderNumber: "desc" },
    take: 500,
    select: {
      id: true,
      orderNumber: true,
      customerId: true,
      items: { select: { quantity: true, rate: true } },
    },
  });

  const paid = await prisma.payment.groupBy({
    by: ["orderId"],
    where: {
      factoryId,
      voidedAt: null,
      orderId: { in: orders.map((o) => o.id) },
    },
    _sum: { amount: true },
  });
  const paidByOrder = new Map(
    paid.map((p) => [p.orderId, toCents(p._sum.amount?.toString() ?? "0")])
  );

  return orders
    .map((o) => {
      const totalCents = o.items.reduce((s, i) => s + lineTotalCents(i.quantity, i.rate), 0);
      const paidCents = paidByOrder.get(o.id) ?? 0;
      return {
        id: o.id,
        orderNumber: o.orderNumber,
        customerId: o.customerId,
        totalCents,
        paidCents,
        balanceCents: totalCents - paidCents,
      };
    })
    .filter((o) => o.balanceCents > 0);
}

export type CustomerBalance = {
  customerId: string;
  salesCents: number;
  paidCents: number;
  outstandingCents: number;
};

// Sales, payments and what is still owed, for one customer or for all customers.
export async function getCustomerBalances(
  factoryId: string,
  customerId?: string
): Promise<Map<string, CustomerBalance>> {
  const items = await prisma.orderItem.findMany({
    where: {
      factoryId,
      order: {
        status: { not: "CANCELLED" },
        ...(customerId ? { customerId } : {}),
      },
    },
    select: { quantity: true, rate: true, order: { select: { customerId: true } } },
  });

  const paid = await prisma.payment.groupBy({
    by: ["customerId"],
    where: {
      factoryId,
      voidedAt: null,
      ...(customerId ? { customerId } : {}),
    },
    _sum: { amount: true },
  });

  const balances = new Map<string, CustomerBalance>();
  const entryFor = (id: string): CustomerBalance => {
    let entry = balances.get(id);
    if (!entry) {
      entry = { customerId: id, salesCents: 0, paidCents: 0, outstandingCents: 0 };
      balances.set(id, entry);
    }
    return entry;
  };

  for (const item of items) {
    entryFor(item.order.customerId).salesCents += lineTotalCents(item.quantity, item.rate);
  }
  for (const row of paid) {
    entryFor(row.customerId).paidCents += toCents(row._sum.amount?.toString() ?? "0");
  }
  for (const entry of balances.values()) {
    entry.outstandingCents = entry.salesCents - entry.paidCents;
  }

  return balances;
}
