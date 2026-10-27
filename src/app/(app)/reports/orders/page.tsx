import { Suspense } from "react";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { StatusBadge } from "@/components/status-badge";
import { formatCents } from "@/lib/money";
import { formatDate, toDateOnly } from "@/lib/dates";
import { formatOrderNumber, STATUS_LABELS } from "@/lib/orders";
import { resolveRange, getOrderRows, PAGE_ROWS } from "@/lib/reports";
import { ReportHeader, ReportFilters, Stat, CappedWarning, NoPermission } from "../report-ui";

type SearchParams = Promise<{ range?: string; from?: string; to?: string }>;

async function OrdersContent({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;

  const user = await getCurrentUser();
  if (!user) return null;
  if (!can(user.role, "finance.view")) return <NoPermission />;

  const range = resolveRange(params);
  const { rows, capped } = await getOrderRows(user.factoryId, range);

  const countOf = (...statuses: string[]) => rows.filter((r) => statuses.includes(r.status)).length;

  const total = rows.length;
  const pending = countOf("PENDING");
  const inProduction = countOf("CUTTING", "PRINTING", "PASTING", "QUALITY_CHECK");
  const toDeliver = countOf("READY", "PARTIALLY_DELIVERED");
  const delivered = countOf("DELIVERED");
  const cancelled = countOf("CANCELLED");

  const shown = rows.slice(0, PAGE_ROWS);

  return (
    <div className="space-y-6">
      <ReportHeader title="Orders Report" report="orders" range={range} />
      <ReportFilters basePath="/reports/orders" range={range} />

      {capped && <CappedWarning />}

      <p className="text-sm text-gray-500">
        Orders created in this period, with the status they have today.
      </p>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Total orders" value={String(total)} />
        <Stat label="Pending" value={String(pending)} />
        <Stat label="In production" value={String(inProduction)} />
        <Stat label="Ready / to deliver" value={String(toDeliver)} />
        <Stat label="Delivered" value={String(delivered)} />
        <Stat label="Cancelled" value={String(cancelled)} tone={cancelled > 0 ? "text-red-700" : ""} />
      </div>

      <section className="rounded-xl border bg-white p-4">
        <h2 className="mb-3 text-lg font-bold">Orders</h2>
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
                  <th className="px-2 py-2 font-medium">Status</th>
                  <th className="px-2 py-2 font-medium">Delivery</th>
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
                      {r.priority === "URGENT" && (
                        <span className="ml-1 rounded-full bg-red-600 px-1.5 py-0.5 text-xs font-bold text-white">
                          URGENT
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-2 py-2">{formatDate(toDateOnly(r.orderDate))}</td>
                    <td className="px-2 py-2">{r.customer}</td>
                    <td className="px-2 py-2">
                      <StatusBadge status={STATUS_LABELS[r.status]} />
                    </td>
                    <td className="whitespace-nowrap px-2 py-2">
                      {formatDate(toDateOnly(r.deliveryDate))}
                    </td>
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
            Showing the latest {PAGE_ROWS} of {rows.length} orders. Download the CSV for the full
            list.
          </p>
        )}
      </section>
    </div>
  );
}

export default function OrdersReportPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p className="text-gray-500">Loading report...</p>}>
      <OrdersContent searchParams={searchParams} />
    </Suspense>
  );
}

