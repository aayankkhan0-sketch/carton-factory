import { prisma } from "@/lib/prisma";
import type { MaterialOption } from "@/lib/costing";

export async function getMaterialOptions(
  factoryId: string,
  includeCosts: boolean
): Promise<MaterialOption[]> {
  const items = await prisma.inventoryItem.findMany({
    where: { factoryId, archivedAt: null },
    orderBy: { name: "asc" },
    select: { id: true, name: true, unit: true, category: true },
    take: 500,
  });

  const latestCost = new Map<string, string>();
  if (includeCosts && items.length > 0) {
    const rows = await prisma.inventoryTransaction.findMany({
      where: {
        factoryId,
        type: "STOCK_IN",
        voidedAt: null,
        unitCost: { not: null },
        itemId: { in: items.map((i) => i.id) },
      },
      orderBy: [{ txDate: "desc" }, { createdAt: "desc" }],
      select: { itemId: true, unitCost: true },
      take: 5000,
    });
    for (const row of rows) {
      if (!latestCost.has(row.itemId) && row.unitCost) {
        latestCost.set(row.itemId, row.unitCost.toString());
      }
    }
  }

  // Raw materials first, then everything else.
  const sorted = [...items].sort((a, b) => {
    const aRaw = a.category === "Raw Material" ? 0 : 1;
    const bRaw = b.category === "Raw Material" ? 0 : 1;
    return aRaw - bRaw || a.name.localeCompare(b.name);
  });

  return sorted.map((item) => ({
    id: item.id,
    name: item.name,
    unit: item.unit,
    latestCost: latestCost.get(item.id) ?? null,
  }));
}

