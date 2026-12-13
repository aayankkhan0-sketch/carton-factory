import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { formatRollNumber } from "@/lib/rolls";
import { formatDate } from "@/lib/dates";

export async function OrderRolls({ orderId }: { orderId: string }) {
  const user = await getCurrentUser();
  if (!user || !can(user.role, "inventory.view")) return null;

  const usages = await prisma.rollUsage.findMany({
    where: { factoryId: user.factoryId, transaction: { orderId, voidedAt: null } },
    include: {
      roll: {
        select: {
          id: true,
          rollNumber: true,
          millName: true,
          quality: true,
          widthInches: true,
          item: { select: { name: true } },
        },
      },
      transaction: { select: { quantityChange: true, txDate: true, supplierName: true } },
    },
  });

  if (usages.length === 0) return null;

  const rows = usages
    .map((u) => ({
      id: u.id,
      roll: u.roll,
      kg: Math.abs(Number(u.transaction.quantityChange.toString())),
      date: u.transaction.txDate,
    }))
    .sort((a, b) => b.date.getTime() - a.date.getTime());

  const totalKg = rows.reduce((sum, r) => sum + r.kg, 0);

  // The supplier lives on the roll's Stock In, so look it up in one extra query.
  const rollIds = Array.from(new Set(rows.map((r) => r.roll.id)));
  const stockIns = await prisma.roll.findMany({
    where: { id: { in: rollIds }, factoryId: user.factoryId },
    select: { id: true, stockIn: { select: { supplierName: true } } },
  });
  const supplierByRoll = new Map(stockIns.map((r) => [r.id, r.stockIn.supplierName]));

  return (
    <section className="rounded-xl border bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">Rolls used</h2>
        <p className="text-sm text-gray-600">
          Total {totalKg.toLocaleString("en-US", { maximumFractionDigits: 2 })} kg
        </p>
      </div>
      <div className="space-y-3">
        {rows.map((r) => (
          <div key={r.id} className="border-b pb-3 last:border-0 last:pb-0">
            <p className="font-semibold">
              <Link href={`/rolls/${r.roll.id}`} className="underline">
                {formatRollNumber(r.roll.rollNumber)}
              </Link>{" "}
              · {r.kg.toLocaleString("en-US", { maximumFractionDigits: 2 })} kg
            </p>
            <p className="text-sm text-gray-600">
              {[
                r.roll.item.name,
                r.roll.quality,
                `${r.roll.widthInches.toString()} in wide`,
                r.roll.millName,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <p className="text-sm text-gray-500">
              {supplierByRoll.get(r.roll.id) ? `From ${supplierByRoll.get(r.roll.id)} · ` : ""}
              Used on {formatDate(r.date)}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

