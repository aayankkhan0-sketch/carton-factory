import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { formatCents } from "@/lib/money";
import { resolveRange, isSalesGroup, type SalesGroup } from "@/lib/reports";
import { getMoneyFlow } from "@/lib/reports-money";
import { ReportHeader, ReportFilters, Stat, CappedWarning, NoPermission } from "../report-ui";
import { GroupToggle } from "../group-toggle";

type SearchParams = Promise<{ range?: string; from?: string; to?: string; by?: string }>;

async function MoneyContent({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;

  const user = await getCurrentUser();
  if (!user) return null;
  if (!can(user.role, "finance.view")) return <NoPermission />;

  const range = resolveRange(params);
  const by: SalesGroup = isSalesGroup(params.by) ? params.by : "day";

  const flow = await getMoneyFlow(user.factoryId, range, by);
  const negative = flow.netCents < 0;

  return (
    <div className="space-y-6">
      <ReportHeader title="Money In vs Out" report="money" range={range} />
      <ReportFilters basePath="/reports/money" range={range} extra={{ by }} />

      {flow.capped && <CappedWarning />}

      <p className="text-sm text-gray-500">
        This report shows cash: money in is payments received from customers, and money out is what
        you actually paid. An order that is not paid yet is not money in. A purchase or bill on a
        supplier&apos;s khata counts as money out when you record the payment, not when you buy.
        (The Expenses report counts spending on the day you buy.)
      </p>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Money in" value={formatCents(flow.inCents)} tone="text-green-700" />
        <Stat label="Money out" value={formatCents(flow.outCents)} tone="text-red-700" />
        <Stat
          label={negative ? "Net (more went out)" : "Net (more came in)"}
          value={(negative ? "−" : "") + formatCents(Math.abs(flow.netCents))}
          tone={negative ? "text-red-700" : "text-green-700"}
        />
      </div>

      <section className="rounded-xl border bg-white p-4">
        <h2 className="mb-3 text-lg font-bold">Where the money out went</h2>
        <div className="space-y-2 text-base">
          <div className="flex justify-between">
            <span>Expenses paid</span>
            <span className="font-semibold">{formatCents(flow.expenseCents)}</span>
          </div>
          <div className="flex justify-between">
            <span>Materials bought without a supplier account</span>
            <span className="font-semibold">{formatCents(flow.purchaseCents)}</span>
          </div>
          <div className="flex justify-between">
            <span>Payments to suppliers</span>
            <span className="font-semibold">{formatCents(flow.supplierPaidCents)}</span>
          </div>
        </div>
      </section>

      <section className="rounded-xl border bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold">
            {by === "day" ? "Day by day" : by === "week" ? "Week by week" : "Month by month"}
          </h2>
          <GroupToggle basePath="/reports/money" range={range} by={by} />
        </div>
        {flow.periods.length === 0 ? (
          <p className="text-gray-500">No money moved in this period.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-gray-500">
                  <th className="px-2 py-2 font-medium">Period</th>
                  <th className="px-2 py-2 text-right font-medium">Money in</th>
                  <th className="px-2 py-2 text-right font-medium">Money out</th>
                  <th className="px-2 py-2 text-right font-medium">Net</th>
                </tr>
              </thead>
              <tbody>
                {flow.periods.map((p) => (
                  <tr key={p.key} className="border-b last:border-0">
                    <td className="px-2 py-2">{p.label}</td>
                    <td className="px-2 py-2 text-right text-green-700">
                      {p.inCents > 0 ? formatCents(p.inCents) : "—"}
                    </td>
                    <td className="px-2 py-2 text-right text-red-700">
                      {p.outCents > 0 ? formatCents(p.outCents) : "—"}
                    </td>
                    <td
                      className={`px-2 py-2 text-right font-semibold ${
                        p.netCents < 0 ? "text-red-700" : "text-green-700"
                      }`}
                    >
                      {p.netCents < 0 ? "−" : ""}
                      {formatCents(Math.abs(p.netCents))}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 font-bold">
                  <td className="px-2 py-2">Total</td>
                  <td className="px-2 py-2 text-right">{formatCents(flow.inCents)}</td>
                  <td className="px-2 py-2 text-right">{formatCents(flow.outCents)}</td>
                  <td className={`px-2 py-2 text-right ${negative ? "text-red-700" : "text-green-700"}`}>
                    {negative ? "−" : ""}
                    {formatCents(Math.abs(flow.netCents))}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export default function MoneyReportPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p className="text-gray-500">Loading report...</p>}>
      <MoneyContent searchParams={searchParams} />
    </Suspense>
  );
}
