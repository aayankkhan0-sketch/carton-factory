import { Suspense } from "react";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { StockBadge } from "@/components/stock-badge";
import { formatCents } from "@/lib/money";
import { formatQty } from "@/lib/inventory";
import { resolveRange } from "@/lib/reports";
import { getInventoryReport } from "@/lib/reports-money";
import { ReportHeader, ReportFilters, Stat, NoPermission } from "../report-ui";

type SearchParams = Promise<{ range?: string; from?: string; to?: string }>;

function signed(value: number, unit: string): string {
  if (value === 0) return "—";
  return (value > 0 ? "+" : "−") + formatQty(Math.abs(value), unit);
}

async function InventoryContent({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;

  const user = await getCurrentUser();
  if (!user) return null;
  if (!can(user.role, "finance.view")) return <NoPermission />;

  const range = resolveRange(params);
  const rows = await getInventoryReport(user.factoryId, range);

  const attention = rows.filter((r) => r.status !== "OK");
  const purchases = rows.reduce((s, r) => s + r.purchaseCents, 0);
  const moved = rows.filter((r) => r.inQty > 0 || r.outQty > 0 || r.adjustQty !== 0).length;

  return (
    <div className="space-y-6">
      <ReportHeader title="Inventory Report" report="inventory" range={range} />
      <ReportFilters basePath="/reports/inventory" range={range} />

      <p className="text-sm text-gray-500">
        &quot;Current stock&quot; is the stock <span className="font-semibold">today</span>. The
        Stock In, Stock Out, Adjustment and Purchases columns cover the chosen period.
      </p>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Items" value={rows.length.toLocaleString("en-US")} />
        <Stat
          label="Low or out of stock"
          value={String(attention.length)}
          tone={attention.length > 0 ? "text-red-700" : ""}
        />
        <Stat label="Items with movement" value={String(moved)} />
        <Stat label="Purchases in period" value={formatCents(purchases)} />
      </div>

      {attention.length > 0 && (
        <section className="rounded-xl border border-red-200 bg-red-50 p-4">
          <h2 className="mb-3 text-lg font-bold text-red-800">Low stock</h2>
          <div className="space-y-2">
            {attention.map((r) => (
              <div key={r.itemId} className="flex flex-wrap items-center justify-between gap-2">
                <Link href={`/inventory/${r.itemId}`} className="font-medium underline">
                  {r.name}
                </Link>
                <span className="flex items-center gap-3">
                  <span>
                    {formatQty(r.currentQty, r.unit)}{" "}
                    <span className="text-sm text-gray-600">
                      (minimum {formatQty(r.minQty, r.unit)})
                    </span>
                  </span>
                  <StockBadge status={r.status} />
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-xl border bg-white p-4">
        <h2 className="mb-3 text-lg font-bold">Stock and movement by item</h2>
        {rows.length === 0 ? (
          <p className="text-gray-500">No inventory items yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-gray-500">
                  <th className="px-2 py-2 font-medium">Item</th>
                  <th className="px-2 py-2 font-medium">Category</th>
                  <th className="px-2 py-2 text-right font-medium">Current stock</th>
                  <th className="px-2 py-2 font-medium">Status</th>
                  <th className="px-2 py-2 text-right font-medium">Stock In</th>
                  <th className="px-2 py-2 text-right font-medium">Stock Out</th>
                  <th className="px-2 py-2 text-right font-medium">Adjustments</th>
                  <th className="px-2 py-2 text-right font-medium">Purchases</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.itemId} className="border-b last:border-0">
                    <td className="px-2 py-2">
                      <Link href={`/inventory/${r.itemId}`} className="underline">
                        {r.name}
                      </Link>
                    </td>
                    <td className="px-2 py-2">{r.category}</td>
                    <td
                      className={`whitespace-nowrap px-2 py-2 text-right font-semibold ${
                        r.currentQty < 0 ? "text-red-700" : ""
                      }`}
                    >
                      {formatQty(r.currentQty, r.unit)}
                    </td>
                    <td className="px-2 py-2">
                      <StockBadge status={r.status} />
                    </td>
                    <td className="whitespace-nowrap px-2 py-2 text-right text-green-700">
                      {r.inQty > 0 ? "+" + formatQty(r.inQty, r.unit) : "—"}
                    </td>
                    <td className="whitespace-nowrap px-2 py-2 text-right text-red-700">
                      {r.outQty > 0 ? "−" + formatQty(r.outQty, r.unit) : "—"}
                    </td>
                    <td className="whitespace-nowrap px-2 py-2 text-right">
                      {signed(r.adjustQty, r.unit)}
                    </td>
                    <td className="px-2 py-2 text-right">
                      {r.purchaseCents > 0 ? formatCents(r.purchaseCents) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-sm text-gray-500">
          Purchases only count Stock In entries that have a cost.
        </p>
      </section>
    </div>
  );
}

export default function InventoryReportPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p className="text-gray-500">Loading report...</p>}>
      <InventoryContent searchParams={searchParams} />
    </Suspense>
  );
}
