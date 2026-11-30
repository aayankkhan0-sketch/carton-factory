import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { toCents } from "@/lib/money";

export type PurchaseRow = {
  id: string;
  itemId: string;
  itemName: string;
  unit: string;
  quantity: number;
  unitCostCents: number;
  totalCents: number;
  date: Date;
  createdAt: Date;
  supplierId: string | null;
  supplierName: string | null;
  note: string | null;
  createdBy: string;
  voided: boolean;
  voidedBy: string | null;
  voidReason: string | null;
};

type Options = {
  from?: Date;
  to?: Date;
  query?: string;
  includeVoided?: boolean;
  take?: number;
  supplierId?: string;
};

// Stock In entries that have a cost count as "Raw Materials" spending.
export async function getPurchases(factoryId: string, options: Options = {}): Promise<PurchaseRow[]> {
  const where: Prisma.InventoryTransactionWhereInput = {
    factoryId,
    type: "STOCK_IN",
    unitCost: { not: null },
  };
  if (!options.includeVoided) where.voidedAt = null;
  if (options.supplierId) where.supplierId = options.supplierId;
  if (options.from || options.to) {
    where.txDate = {
      ...(options.from ? { gte: options.from } : {}),
      ...(options.to ? { lte: options.to } : {}),
    };
  }
  if (options.query) {
    where.OR = [
      { item: { name: { contains: options.query, mode: "insensitive" } } },
      { supplierName: { contains: options.query, mode: "insensitive" } },
      { note: { contains: options.query, mode: "insensitive" } },
    ];
  }

  const rows = await prisma.inventoryTransaction.findMany({
    where,
    orderBy: [{ txDate: "desc" }, { createdAt: "desc" }],
    ...(options.take ? { take: options.take } : {}),
    include: {
      item: { select: { id: true, name: true, unit: true } },
      createdBy: { select: { fullName: true } },
      voidedBy: { select: { fullName: true } },
    },
  });

  return rows.map((row) => {
    const quantity = Number(row.quantityChange.toString());
    const unitCostCents = toCents(row.unitCost?.toString() ?? "0");
    return {
      id: row.id,
      itemId: row.item.id,
      itemName: row.item.name,
      unit: row.item.unit,
      quantity,
      unitCostCents,
      totalCents: Math.round(quantity * unitCostCents),
      date: row.txDate,
      createdAt: row.createdAt,
      supplierId: row.supplierId,
      supplierName: row.supplierName,
      note: row.note,
      createdBy: row.createdBy.fullName,
      voided: !!row.voidedAt,
      voidedBy: row.voidedBy?.fullName ?? null,
      voidReason: row.voidReason,
    };
  });
}

export async function sumPurchasesCents(
  factoryId: string,
  options: Omit<Options, "includeVoided" | "take"> = {}
): Promise<number> {
  const rows = await getPurchases(factoryId, { ...options, includeVoided: false });
  return rows.reduce((sum, row) => sum + row.totalCents, 0);
}
