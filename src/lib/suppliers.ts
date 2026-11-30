import { prisma } from "@/lib/prisma";
import { formatCents, toCents } from "@/lib/money";
import { dateKey } from "@/lib/dates";
import { formatQty } from "@/lib/inventory";
import { METHOD_LABELS } from "@/lib/payments";
import { getPurchases } from "@/lib/purchases";

export type SupplierBalance = {
  supplierId: string;
  billsCents: number;
  paidCents: number;
  owedCents: number; // negative means the supplier owes you (advance paid)
};

// What you owe each supplier: bills (Stock In purchases + on-account bills) minus payments.
export async function getSupplierBalances(
  factoryId: string,
  supplierId?: string
): Promise<Map<string, SupplierBalance>> {
  const purchaseRows = await prisma.inventoryTransaction.findMany({
    where: {
      factoryId,
      type: "STOCK_IN",
      voidedAt: null,
      unitCost: { not: null },
      supplierId: supplierId ?? { not: null },
    },
    select: { supplierId: true, quantityChange: true, unitCost: true },
  });

  const billRows = await prisma.expense.groupBy({
    by: ["supplierId"],
    where: {
      factoryId,
      voidedAt: null,
      onAccount: true,
      supplierId: supplierId ?? { not: null },
    },
    _sum: { amount: true },
  });

  const paymentRows = await prisma.supplierPayment.groupBy({
    by: ["supplierId"],
    where: { factoryId, voidedAt: null, ...(supplierId ? { supplierId } : {}) },
    _sum: { amount: true },
  });

  const balances = new Map<string, SupplierBalance>();
  const entryFor = (id: string): SupplierBalance => {
    let entry = balances.get(id);
    if (!entry) {
      entry = { supplierId: id, billsCents: 0, paidCents: 0, owedCents: 0 };
      balances.set(id, entry);
    }
    return entry;
  };

  for (const row of purchaseRows) {
    if (!row.supplierId || !row.unitCost) continue;
    entryFor(row.supplierId).billsCents += Math.round(
      Number(row.quantityChange.toString()) * toCents(row.unitCost.toString())
    );
  }
  for (const row of billRows) {
    if (!row.supplierId) continue;
    entryFor(row.supplierId).billsCents += toCents(row._sum.amount?.toString() ?? "0");
  }
  for (const row of paymentRows) {
    entryFor(row.supplierId).paidCents += toCents(row._sum.amount?.toString() ?? "0");
  }
  for (const entry of balances.values()) {
    entry.owedCents = entry.billsCents - entry.paidCents;
  }

  return balances;
}

export type StatementEntry = {
  key: string;
  kind: "purchase" | "bill" | "payment";
  id: string;
  date: string;
  createdAt: number;
  title: string;
  detail: string;
  billCents: number;
  paymentCents: number;
  voided: boolean;
  voidedBy: string | null;
  voidReason: string | null;
  recordedBy: string;
  itemId: string | null;
  balanceAfterCents: number | null;
};

const STATEMENT_LIMIT = 300;

// The khata page: every bill and payment, newest first, with the balance after each.
export async function getSupplierStatement(
  factoryId: string,
  supplierId: string,
  includeVoided: boolean
): Promise<{ entries: StatementEntry[]; truncated: boolean }> {
  const purchases = await getPurchases(factoryId, {
    supplierId,
    includeVoided,
    take: STATEMENT_LIMIT,
  });

  const bills = await prisma.expense.findMany({
    where: {
      factoryId,
      supplierId,
      onAccount: true,
      ...(includeVoided ? {} : { voidedAt: null }),
    },
    orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
    take: STATEMENT_LIMIT,
    include: {
      category: { select: { name: true } },
      createdBy: { select: { fullName: true } },
      voidedBy: { select: { fullName: true } },
    },
  });

  const payments = await prisma.supplierPayment.findMany({
    where: {
      factoryId,
      supplierId,
      ...(includeVoided ? {} : { voidedAt: null }),
    },
    orderBy: [{ paymentDate: "desc" }, { createdAt: "desc" }],
    take: STATEMENT_LIMIT,
    include: {
      createdBy: { select: { fullName: true } },
      voidedBy: { select: { fullName: true } },
    },
  });

  const truncated =
    purchases.length >= STATEMENT_LIMIT ||
    bills.length >= STATEMENT_LIMIT ||
    payments.length >= STATEMENT_LIMIT;

  const entries: StatementEntry[] = [
    ...purchases.map(
      (p): StatementEntry => ({
        key: `p-${p.id}`,
        kind: "purchase",
        id: p.id,
        date: dateKey(p.date),
        createdAt: p.createdAt.getTime(),
        title: `${p.itemName} purchase`,
        detail: `${formatQty(p.quantity, p.unit)} × ${formatCents(p.unitCostCents)}${
          p.note ? " · " + p.note : ""
        }`,
        billCents: p.totalCents,
        paymentCents: 0,
        voided: p.voided,
        voidedBy: p.voidedBy,
        voidReason: p.voidReason,
        recordedBy: p.createdBy,
        itemId: p.itemId,
        balanceAfterCents: null,
      })
    ),
    ...bills.map(
      (b): StatementEntry => ({
        key: `b-${b.id}`,
        kind: "bill",
        id: b.id,
        date: dateKey(b.expenseDate),
        createdAt: b.createdAt.getTime(),
        title: b.description,
        detail: `Bill · ${b.category.name}${b.notes ? " · " + b.notes : ""}`,
        billCents: toCents(b.amount.toString()),
        paymentCents: 0,
        voided: !!b.voidedAt,
        voidedBy: b.voidedBy?.fullName ?? null,
        voidReason: b.voidReason,
        recordedBy: b.createdBy.fullName,
        itemId: null,
        balanceAfterCents: null,
      })
    ),
    ...payments.map(
      (p): StatementEntry => ({
        key: `y-${p.id}`,
        kind: "payment",
        id: p.id,
        date: dateKey(p.paymentDate),
        createdAt: p.createdAt.getTime(),
        title: "Payment",
        detail: `${METHOD_LABELS[p.method]}${p.referenceNo ? " · Ref: " + p.referenceNo : ""}${
          p.notes ? " · " + p.notes : ""
        }`,
        billCents: 0,
        paymentCents: toCents(p.amount.toString()),
        voided: !!p.voidedAt,
        voidedBy: p.voidedBy?.fullName ?? null,
        voidReason: p.voidReason,
        recordedBy: p.createdBy.fullName,
        itemId: null,
        balanceAfterCents: null,
      })
    ),
  ];

  // Oldest first, to work out the running balance. Voided entries do not count.
  entries.sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);

  if (!truncated) {
    let balance = 0;
    for (const entry of entries) {
      if (entry.voided) continue;
      balance += entry.billCents - entry.paymentCents;
      entry.balanceAfterCents = balance;
    }
  }

  return { entries: entries.reverse(), truncated };
}
