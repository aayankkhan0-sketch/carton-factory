import { prisma } from "@/lib/prisma";
import { dateKey, toDateOnly } from "@/lib/dates";
import { formatCents, toCents } from "@/lib/money";
import { getCustomerBalances } from "@/lib/balances";
import { getPurchases } from "@/lib/purchases";
import { stockStatus, formatQty, type StockStatus } from "@/lib/inventory";
import { METHOD_LABELS, type PaymentMethodValue } from "@/lib/payments";
import { mondayOf, MAX_ROWS, type DateRange, type SalesGroup } from "@/lib/reports";

// ---------- Grouping by day / week / month ----------

function keyFor(date: string, by: SalesGroup): string {
  return by === "day" ? date : by === "week" ? mondayOf(date) : date.slice(0, 7);
}

function labelFor(key: string, by: SalesGroup): string {
  const text = (d: string) =>
    toDateOnly(d).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  if (by === "day") return text(key);
  if (by === "week") return "Week of " + text(key);
  return toDateOnly(key + "-01").toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export type AmountPeriod = { key: string; label: string; count: number; totalCents: number };

export function groupAmounts(
  entries: { date: string; cents: number }[],
  by: SalesGroup
): AmountPeriod[] {
  const map = new Map<string, AmountPeriod>();
  for (const entry of entries) {
    const key = keyFor(entry.date, by);
    const period = map.get(key) ?? { key, label: labelFor(key, by), count: 0, totalCents: 0 };
    period.count += 1;
    period.totalCents += entry.cents;
    map.set(key, period);
  }
  return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
}

// ---------- Payments ----------

export type PaymentRow = {
  id: string;
  date: string;
  customerId: string;
  customer: string;
  orderId: string | null;
  orderNumber: number | null;
  method: PaymentMethodValue;
  referenceNo: string | null;
  notes: string | null;
  amountCents: number;
};

export async function getPaymentRows(
  factoryId: string,
  range: DateRange
): Promise<{ rows: PaymentRow[]; capped: boolean }> {
  const payments = await prisma.payment.findMany({
    where: {
      factoryId,
      voidedAt: null,
      paymentDate: { gte: toDateOnly(range.from), lte: toDateOnly(range.to) },
    },
    orderBy: [{ paymentDate: "desc" }, { createdAt: "desc" }],
    take: MAX_ROWS + 1,
    select: {
      id: true,
      paymentDate: true,
      method: true,
      referenceNo: true,
      notes: true,
      amount: true,
      customer: { select: { id: true, name: true } },
      order: { select: { id: true, orderNumber: true } },
    },
  });

  const rows = payments.slice(0, MAX_ROWS).map((p) => ({
    id: p.id,
    date: dateKey(p.paymentDate),
    customerId: p.customer.id,
    customer: p.customer.name,
    orderId: p.order?.id ?? null,
    orderNumber: p.order?.orderNumber ?? null,
    method: p.method,
    referenceNo: p.referenceNo,
    notes: p.notes,
    amountCents: toCents(p.amount.toString()),
  }));

  return { rows, capped: payments.length > MAX_ROWS };
}

export type OutstandingRow = {
  customerId: string;
  name: string;
  companyName: string | null;
  phone: string | null;
  whatsapp: string | null;
  salesCents: number;
  paidCents: number;
  outstandingCents: number;
};

// Customers who owe money right now, biggest balance first.
export async function getOutstanding(factoryId: string): Promise<OutstandingRow[]> {
  const balances = await getCustomerBalances(factoryId);
  const owing = Array.from(balances.values()).filter((b) => b.outstandingCents > 0);

  const customers = await prisma.customer.findMany({
    where: { factoryId, id: { in: owing.map((b) => b.customerId) } },
    select: { id: true, name: true, companyName: true, phone: true, whatsapp: true },
  });
  const byId = new Map(customers.map((c) => [c.id, c]));

  const rows: OutstandingRow[] = [];
  for (const balance of owing) {
    const customer = byId.get(balance.customerId);
    if (!customer) continue;
    rows.push({
      customerId: customer.id,
      name: customer.name,
      companyName: customer.companyName,
      phone: customer.phone,
      whatsapp: customer.whatsapp,
      salesCents: balance.salesCents,
      paidCents: balance.paidCents,
      outstandingCents: balance.outstandingCents,
    });
  }
  return rows.sort((a, b) => b.outstandingCents - a.outstandingCents);
}

// ---------- Expenses (typed expenses + raw material purchases) ----------

export type ExpenseEntry = {
  kind: "expense" | "purchase";
  id: string;
  date: string;
  category: string;
  description: string;
  method: string;
  detail: string;
  amountCents: number;
  itemId: string | null;
};

export async function getExpenseEntries(
  factoryId: string,
  range: DateRange
): Promise<{ entries: ExpenseEntry[]; capped: boolean }> {
  const from = toDateOnly(range.from);
  const to = toDateOnly(range.to);

  const expenses = await prisma.expense.findMany({
    where: { factoryId, voidedAt: null, expenseDate: { gte: from, lte: to } },
    orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
    take: MAX_ROWS + 1,
    select: {
      id: true,
      expenseDate: true,
      description: true,
      method: true,
      notes: true,
      amount: true,
      onAccount: true,
      category: { select: { name: true } },
    },
  });
  const purchases = await getPurchases(factoryId, { from, to });

  const entries: ExpenseEntry[] = [
    ...expenses.slice(0, MAX_ROWS).map(
      (e): ExpenseEntry => ({
        kind: "expense",
        id: e.id,
        date: dateKey(e.expenseDate),
        category: e.category.name,
        description: e.description,
        method: e.onAccount ? "On supplier account" : METHOD_LABELS[e.method],
        detail: e.notes ?? "",
        amountCents: toCents(e.amount.toString()),
        itemId: null,
      })
    ),
    ...purchases.slice(0, MAX_ROWS).map(
      (p): ExpenseEntry => ({
        kind: "purchase",
        id: p.id,
        date: dateKey(p.date),
        category: "Raw Materials",
        description: `${p.itemName} purchase`,
        method: "Inventory purchase",
        detail: `${formatQty(p.quantity, p.unit)} × ${formatCents(p.unitCostCents)}${
          p.supplierName ? " · " + p.supplierName : ""
        }`,
        amountCents: p.totalCents,
        itemId: p.itemId,
      })
    ),
  ].sort((a, b) => b.date.localeCompare(a.date));

  return {
    entries,
    capped: expenses.length > MAX_ROWS || purchases.length > MAX_ROWS,
  };
}

// ---------- Money in vs money out (cash basis) ----------

export type FlowPeriod = {
  key: string;
  label: string;
  inCents: number;
  outCents: number;
  netCents: number;
};

export type MoneyFlow = {
  inCents: number;
  expenseCents: number;
  purchaseCents: number;
  supplierPaidCents: number;
  outCents: number;
  netCents: number;
  periods: FlowPeriod[];
  capped: boolean;
};

// Money in = customer payments received.
// Money out = expenses paid + materials bought without a supplier account (paid at once)
//             + payments made to suppliers. Bills and purchases on a supplier's khata
//             count when you pay them, not when you buy.
export async function getMoneyFlow(
  factoryId: string,
  range: DateRange,
  by: SalesGroup
): Promise<MoneyFlow> {
  const from = toDateOnly(range.from);
  const to = toDateOnly(range.to);

  const payments = await prisma.payment.findMany({
    where: { factoryId, voidedAt: null, paymentDate: { gte: from, lte: to } },
    select: { paymentDate: true, amount: true },
    take: MAX_ROWS + 1,
  });
  const expenses = await prisma.expense.findMany({
    where: { factoryId, voidedAt: null, onAccount: false, expenseDate: { gte: from, lte: to } },
    select: { expenseDate: true, amount: true },
    take: MAX_ROWS + 1,
  });
  const supplierPayments = await prisma.supplierPayment.findMany({
    where: { factoryId, voidedAt: null, paymentDate: { gte: from, lte: to } },
    select: { paymentDate: true, amount: true },
    take: MAX_ROWS + 1,
  });
  const allPurchases = await getPurchases(factoryId, { from, to });
  const purchases = allPurchases.filter((p) => p.supplierId === null);

  const map = new Map<string, FlowPeriod>();
  const periodFor = (date: string): FlowPeriod => {
    const key = keyFor(date, by);
    let period = map.get(key);
    if (!period) {
      period = { key, label: labelFor(key, by), inCents: 0, outCents: 0, netCents: 0 };
      map.set(key, period);
    }
    return period;
  };

  let inCents = 0;
  let expenseCents = 0;
  let purchaseCents = 0;
  let supplierPaidCents = 0;

  for (const p of payments.slice(0, MAX_ROWS)) {
    const cents = toCents(p.amount.toString());
    inCents += cents;
    periodFor(dateKey(p.paymentDate)).inCents += cents;
  }
  for (const e of expenses.slice(0, MAX_ROWS)) {
    const cents = toCents(e.amount.toString());
    expenseCents += cents;
    periodFor(dateKey(e.expenseDate)).outCents += cents;
  }
  for (const p of purchases.slice(0, MAX_ROWS)) {
    purchaseCents += p.totalCents;
    periodFor(dateKey(p.date)).outCents += p.totalCents;
  }
  for (const p of supplierPayments.slice(0, MAX_ROWS)) {
    const cents = toCents(p.amount.toString());
    supplierPaidCents += cents;
    periodFor(dateKey(p.paymentDate)).outCents += cents;
  }

  const periods = Array.from(map.values())
    .map((p) => ({ ...p, netCents: p.inCents - p.outCents }))
    .sort((a, b) => a.key.localeCompare(b.key));

  const outCents = expenseCents + purchaseCents + supplierPaidCents;

  return {
    inCents,
    expenseCents,
    purchaseCents,
    supplierPaidCents,
    outCents,
    netCents: inCents - outCents,
    periods,
    capped:
      payments.length > MAX_ROWS ||
      expenses.length > MAX_ROWS ||
      supplierPayments.length > MAX_ROWS ||
      allPurchases.length > MAX_ROWS,
  };
}

// ---------- Inventory ----------

export type InventoryReportRow = {
  itemId: string;
  name: string;
  category: string;
  unit: string;
  currentQty: number;
  minQty: number;
  status: StockStatus;
  inQty: number;
  outQty: number;
  adjustQty: number;
  purchaseCents: number;
};

export async function getInventoryReport(
  factoryId: string,
  range: DateRange
): Promise<InventoryReportRow[]> {
  const from = toDateOnly(range.from);
  const to = toDateOnly(range.to);

  const items = await prisma.inventoryItem.findMany({
    where: { factoryId, archivedAt: null },
    orderBy: { name: "asc" },
    take: 1000,
    select: { id: true, name: true, category: true, unit: true, minStock: true },
  });
  const ids = items.map((i) => i.id);

  const current = await prisma.inventoryTransaction.groupBy({
    by: ["itemId"],
    where: { factoryId, voidedAt: null, itemId: { in: ids } },
    _sum: { quantityChange: true },
  });
  const moves = await prisma.inventoryTransaction.groupBy({
    by: ["itemId", "type"],
    where: {
      factoryId,
      voidedAt: null,
      itemId: { in: ids },
      txDate: { gte: from, lte: to },
    },
    _sum: { quantityChange: true },
  });
  const purchases = await getPurchases(factoryId, { from, to });

  const currentMap = new Map(
    current.map((c) => [c.itemId, Number(c._sum.quantityChange?.toString() ?? "0")])
  );
  const moveMap = new Map(
    moves.map((m) => [`${m.itemId}:${m.type}`, Number(m._sum.quantityChange?.toString() ?? "0")])
  );
  const purchaseMap = new Map<string, number>();
  for (const p of purchases) {
    purchaseMap.set(p.itemId, (purchaseMap.get(p.itemId) ?? 0) + p.totalCents);
  }

  return items.map((item) => {
    const currentQty = currentMap.get(item.id) ?? 0;
    const minQty = Number(item.minStock.toString());
    const move = (type: string) => moveMap.get(`${item.id}:${type}`) ?? 0;
    return {
      itemId: item.id,
      name: item.name,
      category: item.category,
      unit: item.unit,
      currentQty,
      minQty,
      status: stockStatus(currentQty, minQty),
      inQty: move("STOCK_IN"),
      outQty: Math.abs(move("STOCK_OUT")),
      adjustQty: move("ADJUSTMENT"),
      purchaseCents: purchaseMap.get(item.id) ?? 0,
    };
  });
}
