import { Suspense } from "react";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { formatCents } from "@/lib/money";
import { formatDate, toDateOnly } from "@/lib/dates";
import { formatOrderNumber } from "@/lib/orders";
import {
  resolveRange,
  rangeQuery,
  getSalesRows,
  groupSales,
  isSalesGroup,
  PAGE_ROWS,
  type SalesGroup,
} from "@/lib/reports";
import { ReportHeader, ReportFilters, Stat, CappedWarning, NoPermission } from "../report-ui";

type SearchParams = Promise<{ range?: string; from?: string; to?: string; by?: string }>;

const GROUPS: { value: SalesGroup; label: string }[] = [
  { value: "day", label: "By day" },
  { value: "week", label: "By week" },
  { value: "month", label: "By month" },
];

async function SalesContent({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;

  const user = await getCurrentUser();
  if (!user) return null;
  if (!can(user.role, "finance.view")) return <NoPermission />;

  const range = resolveRange(params);
  const by: SalesGroup = isSalesGroup(params.by) ? params.by : "day";

  const { rows, capped } = await getSalesRows(user.factoryId, range);

  const totalCents = rows.reduce((s, r) => s + r.totalCents, 0);
  const totalBoxes = rows.reduce((s, r) => s + r.boxes, 0);
  const average = rows.length > 0 ? Math.round(totalCents / rows.length) : 0;
  const periods = groupSales(rows, by);

  const customerMap = new Map<
    string,
    { id: string; name: string; orders: number; boxes: number; totalCents: number }
  >();
  for (const r of rows) {
    const entry = customerMap.get(r.customerId) ?? {
      id: r.customerId,
      name: r.customer,
      orders: 0,
      boxes: 0,
      totalCents: 0,
    };
    entry.orders += 1;
    entry.boxes += r.boxes;
    entry.totalCents += r.totalCents;
    customerMap.set(r.customerId, entry);
  }
  const topCustomers = Array.from(customerMap.values())
    .sort((a, b) => b.totalCents - a.totalCents)
    .slice(0, 10);

  const shown = rows.slice(0, PAGE_ROWS);

  return (
    <div className="space-y-6">
      <ReportHeader title="Sales Report" report="sales" range={range} />
      <ReportFilters basePath="/reports/sales" range={range} extra={{ by }} />

      {capped && <CappedWarning />}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total sales" value={formatCents(totalCents)} />
        <Stat label="Orders" value={rows.length.toLocaleString("en-US")} />
        <Stat label="Boxes" value={totalBoxes.toLocaleString("en-US")} />
        <Stat label="Average order" value={formatCents(average)} />
      </div>

      <section className="rounded-xl border bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold">Sales {by === "day" ? "by day" : by === "week" ? "by week" : "by month"}</h2>
          <div className="no-print flex gap-2">
            {GROUPS.map((g) => (
              <Link
                key={g.value}
                href={`/reports/sales?${rangeQuery(range, { by: g.value })}`}
                className={`rounded-full border px-3 py-1 text-sm font-medium ${
                  by === g.value ? "border-blue-600 bg-blue-600 text-white" : "hover:bg-gray-100"
                }`}
              >
                {g.label}
              </Link>
            ))}
          </div>
        </div>
        {periods.length === 0 ? (
          <p className="text-gray-500">No sales in this period.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-gray-500">
                  <th className="px-2 py-2 font-medium">Period</th>
                  <th className="px-2 py-2 text-right font-medium">Orders</th>
                  <th className="px-2 py-2 text-right font-medium">Boxes</th>
                  <th className="px-2 py-2 text-right font-medium">Sales</th>
                </tr>
              </thead>
              <tbody>
                {periods.map((p) => (
                  <tr key={p.key} className="border-b last:border-0">
                    <td className="px-2 py-2">{p.label}</td>
                    <td className="px-2 py-2 text-right">{p.orders}</td>
                    <td className="px-2 py-2 text-right">{p.boxes.toLocaleString("en-US")}</td>
                    <td className="px-2 py-2 text-right font-semibold">{formatCents(p.totalCents)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 font-bold">
                  <td className="px-2 py-2">Total</td>
                  <td className="px-2 py-2 text-right">{rows.length}</td>
                  <td className="px-2 py-2 text-right">{totalBoxes.toLocaleString("en-US")}</td>
                  <td className="px-2 py-2 text-right">{formatCents(totalCents)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-xl border bg-white p-4">
        <h2 className="mb-3 text-lg font-bold">Top customers</h2>
        {topCustomers.length === 0 ? (
          <p className="text-gray-500">No sales in this period.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-gray-500">
                  <th className="px-2 py-2 font-medium">Customer</th>
                  <th className="px-2 py-2 text-right font-medium">Orders</th>
                  <th className="px-2 py-2 text-right font-medium">Boxes</th>
                  <th className="px-2 py-2 text-right font-medium">Sales</th>
                  <th className="px-2 py-2 text-right font-medium">Share</th>
                </tr>
              </thead>
              <tbody>
                {topCustomers.map((c) => (
                  <tr key={c.id} className="border-b last:border-0">
                    <td className="px-2 py-2">
                      <Link href={`/customers/${c.id}`} className="underline">
                        {c.name}
                      </Link>
                    </td>
                    <td className="px-2 py-2 text-right">{c.orders}</td>
                    <td className="px-2 py-2 text-right">{c.boxes.toLocaleString("en-US")}</td>
                    <td className="px-2 py-2 text-right font-semibold">{formatCents(c.totalCents)}</td>
                    <td className="px-2 py-2 text-right text-gray-600">
                      {totalCents > 0 ? Math.round((c.totalCents / totalCents) * 100) : 0}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-xl border bg-white p-4">
        <h2 className="mb-3 text-lg font-bold">Orders in this period</h2>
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
                  <th className="px-2 py-2 text-right font-medium">Boxes</th>
                  <th className="px-2 py-2 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.orderId} className="border-b last:border-0">
                    <td className="px-2 py-2">
                      <Link href={`/orders/${r.orderId}`} className="underline">
                        {formatOrderNumber(r.orderNumber)}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap px-2 py-2">{formatDate(toDateOnly(r.orderDate))}</td>
                    <td className="px-2 py-2">{r.customer}</td>
                    <td className="px-2 py-2 text-right">{r.boxes.toLocaleString("en-US")}</td>
                    <td className="px-2 py-2 text-right font-semibold">{formatCents(r.totalCents)}</td>
                  </tr>
                ))}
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

export default function SalesReportPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p className="text-gray-500">Loading report...</p>}>
      <SalesContent searchParams={searchParams} />
    </Suspense>
  );
}

