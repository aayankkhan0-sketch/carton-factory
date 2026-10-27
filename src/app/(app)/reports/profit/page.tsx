import { Suspense } from "react";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { formatCents } from "@/lib/money";
import { formatDate, toDateOnly } from "@/lib/dates";
import { formatOrderNumber } from "@/lib/orders";
import { resolveRange, getProfitRows, PAGE_ROWS } from "@/lib/reports";
import { ReportHeader, ReportFilters, Stat, CappedWarning, NoPermission } from "../report-ui";

type SearchParams = Promise<{ range?: string; from?: string; to?: string }>;

async function ProfitContent({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;

  const user = await getCurrentUser();
  if (!user) return null;
  if (!can(user.role, "finance.view")) return <NoPermission />;

  const range = resolveRange(params);
  const { rows, capped } = await getProfitRows(user.factoryId, range);

  const costed = rows.filter((r) => r.costCents !== null);
  const uncosted = rows.length - costed.length;

  const sellingCosted = costed.reduce((s, r) => s + r.sellingCents, 0);
  const totalCost = costed.reduce((s, r) => s + (r.costCents ?? 0), 0);
  const totalProfit = sellingCosted - totalCost;
  const percent = totalCost > 0 ? (totalProfit / totalCost) * 100 : null;
  const losses = costed.filter((r) => (r.profitCents ?? 0) < 0).length;

  const shown = rows.slice(0, PAGE_ROWS);

  return (
    <div className="space-y-6">
      <ReportHeader title="Profit Report" report="profit" range={range} />
      <ReportFilters basePath="/reports/profit" range={range} />

      {capped && <CappedWarning />}

      <p className="text-sm text-gray-500">
        Profit = selling total minus the costing added to the order (materials and other costs).
        Orders without costing are listed but are not included in the profit totals.
      </p>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Orders with costing" value={String(costed.length)} />
        <Stat
          label="Orders without costing"
          value={String(uncosted)}
          tone={uncosted > 0 ? "text-orange-700" : ""}
        />
        <Stat label="Selling total (costed orders)" value={formatCents(sellingCosted)} />
        <Stat label="Total cost" value={formatCents(totalCost)} />
        <Stat
          label={totalProfit < 0 ? "Loss" : "Profit"}
          value={formatCents(Math.abs(totalProfit))}
          tone={totalProfit < 0 ? "text-red-700" : "text-green-700"}
        />
        <Stat
          label="Profit on cost"
          value={percent === null ? "—" : `${percent.toFixed(1)}%`}
          tone={percent !== null && percent < 0 ? "text-red-700" : ""}
        />
      </div>

      {losses > 0 && (
        <p className="rounded-lg bg-red-50 p-3 font-medium text-red-800">
          {losses} order{losses === 1 ? " is" : "s are"} selling below cost in this period.
        </p>
      )}

      <section className="rounded-xl border bg-white p-4">
        <h2 className="mb-3 text-lg font-bold">Profit by order</h2>
        {shown.length === 0 ? (
          <p className="text-gray-500">No orders in this period.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-gray-500">
                  <th className="px-2 py-2 font-medium">Order</th>
                  <th className="px-2 py-2 font-medium">Date</th>
                  <th className="px-2 py-2 font-medium">Customer</th>
                  <th className="px-2 py-2 text-right font-medium">Selling</th>
                  <th className="px-2 py-2 text-right font-medium">Cost</th>
                  <th className="px-2 py-2 text-right font-medium">Profit</th>
                  <th className="px-2 py-2 text-right font-medium">On cost</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => {
                  const loss = r.profitCents !== null && r.profitCents < 0;
                  return (
                    <tr key={r.orderId} className="border-b last:border-0">
                      <td className="px-2 py-2">
                        <Link href={`/orders/${r.orderId}`} className="underline">
                          {formatOrderNumber(r.orderNumber)}
                        </Link>
                      </td>
                      <td className="whitespace-nowrap px-2 py-2">
                        {formatDate(toDateOnly(r.orderDate))}
                      </td>
                      <td className="px-2 py-2">{r.customer}</td>
                      <td className="px-2 py-2 text-right">{formatCents(r.sellingCents)}</td>
                      {r.costCents === null || r.profitCents === null ? (
                        <td colSpan={3} className="px-2 py-2 text-right text-gray-400">
                          No costing{" "}
                          <Link
                            href={`/orders/${r.orderId}/costing`}
                            className="no-print text-blue-700 underline"
                          >
                            add
                          </Link>
                        </td>
                      ) : (
                        <>
                          <td className="px-2 py-2 text-right">{formatCents(r.costCents)}</td>
                          <td
                            className={`px-2 py-2 text-right font-semibold ${
                              loss ? "text-red-700" : "text-green-700"
                            }`}
                          >
                            {loss ? "−" : ""}
                            {formatCents(Math.abs(r.profitCents))}
                          </td>
                          <td className={`px-2 py-2 text-right ${loss ? "text-red-700" : ""}`}>
                            {r.percentOnCost === null ? "—" : `${r.percentOnCost.toFixed(1)}%`}
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {rows.length > PAGE_ROWS && (
          <p className="mt-2 text-sm text-gray-500">
            Showing the latest {PAGE_ROWS} of {rows.length} orders. The totals above include all of
            them. Download the CSV for the full list.
          </p>
        )}
      </section>
    </div>
  );
}

export default function ProfitReportPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p className="text-gray-500">Loading report...</p>}>
      <ProfitContent searchParams={searchParams} />
    </Suspense>
  );
}
