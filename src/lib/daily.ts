import { prisma } from "@/lib/prisma";
import { toDateOnly } from "@/lib/dates";
import { formatCents, lineTotalCents, toCents } from "@/lib/money";
import { formatOrderNumber } from "@/lib/orders";
import { formatQty } from "@/lib/inventory";
import { METHOD_LABELS, type PaymentMethodValue } from "@/lib/payments";
import { SUPPLIER_TYPE_LABELS } from "@/lib/supplier-types";
import { getPurchases } from "@/lib/purchases";

export type DayLine = {
  key: string;
  direction: "in" | "out";
  title: string;
  detail: string;
  method: PaymentMethodValue;
  amountCents: number;
  href: string | null;
};

// Everything that moved money on one day (cash basis).
// Bills and purchases on a supplier's khata are not here: they count when you pay them.
export async function getDayLines(factoryId: string, date: string): Promise<DayLine[]> {
  const day = toDateOnly(date);

  const payments = await prisma.payment.findMany({
    where: { factoryId, voidedAt: null, paymentDate: day },
    orderBy: { createdAt: "asc" },
    include: {
      customer: { select: { id: true, name: true } },
      order: { select: { id: true, orderNumber: true } },
    },
  });

  const expenses = await prisma.expense.findMany({
    where: { factoryId, voidedAt: null, onAccount: false, expenseDate: day },
    orderBy: { createdAt: "asc" },
    include: { category: { select: { name: true } } },
  });

  const supplierPayments = await prisma.supplierPayment.findMany({
    where: { factoryId, voidedAt: null, paymentDate: day },
    orderBy: { createdAt: "asc" },
    include: { supplier: { select: { id: true, name: true, type: true } } },
  });

  // Materials bought without a supplier account are treated as paid in cash at once.
  const cashPurchases = (await getPurchases(factoryId, { from: day, to: day })).filter(
    (p) => p.supplierId === null
  );

  const lines: DayLine[] = [
    ...payments.map(
      (p): DayLine => ({
        key: `pay-${p.id}`,
        direction: "in",
        title: p.customer.name,
        detail: `${p.order ? formatOrderNumber(p.order.orderNumber) : "Advance / on account"}${
          p.referenceNo ? " · Ref: " + p.referenceNo : ""
        }`,
        method: p.method,
        amountCents: toCents(p.amount.toString()),
        href: `/customers/${p.customer.id}`,
      })
    ),
    ...expenses.map(
      (e): DayLine => ({
        key: `exp-${e.id}`,
        direction: "out",
        title: e.description,
        detail: `Expense · ${e.category.name}`,
        method: e.method,
        amountCents: toCents(e.amount.toString()),
        href: "/expenses",
      })
    ),
    ...cashPurchases.map(
      (p): DayLine => ({
        key: `buy-${p.id}`,
        direction: "out",
        title: `${p.itemName} purchase`,
        detail: `${formatQty(p.quantity, p.unit)} × ${formatCents(p.unitCostCents)} · paid at once${
          p.supplierName ? " · " + p.supplierName : ""
        }`,
        method: "CASH",
        amountCents: p.totalCents,
        href: `/inventory/${p.itemId}`,
      })
    ),
    ...supplierPayments.map(
      (p): DayLine => ({
        key: `sup-${p.id}`,
        direction: "out",
        title: `Paid ${p.supplier.name}`,
        detail: `${SUPPLIER_TYPE_LABELS[p.supplier.type]}${
          p.referenceNo ? " · Ref: " + p.referenceNo : ""
        }`,
        method: p.method,
        amountCents: toCents(p.amount.toString()),
        href: `/suppliers/${p.supplier.id}`,
      })
    ),
  ];

  return lines;
}

// Cash that came in and went out over a range of days (both ends included).
export async function getCashFlow(
  factoryId: string,
  from: string,
  to: string
): Promise<{ inCents: number; outCents: number }> {
  if (from > to) return { inCents: 0, outCents: 0 };

  const fromDate = toDateOnly(from);
  const toDate = toDateOnly(to);

  const received = await prisma.payment.aggregate({
    where: {
      factoryId,
      voidedAt: null,
      method: "CASH",
      paymentDate: { gte: fromDate, lte: toDate },
    },
    _sum: { amount: true },
  });
  const spent = await prisma.expense.aggregate({
    where: {
      factoryId,
      voidedAt: null,
      onAccount: false,
      method: "CASH",
      expenseDate: { gte: fromDate, lte: toDate },
    },
    _sum: { amount: true },
  });
  const paidSuppliers = await prisma.supplierPayment.aggregate({
    where: {
      factoryId,
      voidedAt: null,
      method: "CASH",
      paymentDate: { gte: fromDate, lte: toDate },
    },
    _sum: { amount: true },
  });
  const purchases = (await getPurchases(factoryId, { from: fromDate, to: toDate })).filter(
    (p) => p.supplierId === null
  );

  return {
    inCents: toCents(received._sum.amount?.toString() ?? "0"),
    outCents:
      toCents(spent._sum.amount?.toString() ?? "0") +
      toCents(paidSuppliers._sum.amount?.toString() ?? "0") +
      purchases.reduce((sum, p) => sum + p.totalCents, 0),
  };
}

export type DayBusiness = {
  ordersCount: number;
  salesCents: number;
  deliveriesCount: number;
  boxesDelivered: number;
  creditCents: number;
};

// What happened in the business that day, apart from cash.
export async function getDayBusiness(factoryId: string, date: string): Promise<DayBusiness> {
  const day = toDateOnly(date);

  const orders = await prisma.order.findMany({
    where: { factoryId, orderDate: day, status: { not: "CANCELLED" } },
    select: { items: { select: { quantity: true, rate: true } } },
  });
  const salesCents = orders.reduce(
    (sum, o) => sum + o.items.reduce((s, i) => s + lineTotalCents(i.quantity, i.rate), 0),
    0
  );

  const deliveries = await prisma.delivery.findMany({
    where: { factoryId, deliveryDate: day, voidedAt: null },
    select: { items: { select: { quantity: true } } },
  });
  const boxesDelivered = deliveries.reduce(
    (sum, d) => sum + d.items.reduce((s, i) => s + i.quantity, 0),
    0
  );

  const creditPurchases = (await getPurchases(factoryId, { from: day, to: day }))
    .filter((p) => p.supplierId !== null)
    .reduce((sum, p) => sum + p.totalCents, 0);
  const bills = await prisma.expense.aggregate({
    where: { factoryId, voidedAt: null, onAccount: true, expenseDate: day },
    _sum: { amount: true },
  });

  return {
    ordersCount: orders.length,
    salesCents,
    deliveriesCount: deliveries.length,
    boxesDelivered,
    creditCents: creditPurchases + toCents(bills._sum.amount?.toString() ?? "0"),
  };
}
