import { Suspense } from "react";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { StatusBadge } from "@/components/status-badge";
import { formatDate, toDateOnly } from "@/lib/dates";
import { formatOrderNumber, STATUS_LABELS, FLOW_STATUSES, type OrderStatusValue } from "@/lib/orders";
import { resolveRange, getActiveProduction, getCompleted, PAGE_ROWS } from "@/lib/reports";
import { ReportHeader, ReportFilters, Stat, NoPermission } from "../report-ui";

type SearchParams = Promise<{ range?: string; from?: string; to?: string }>;

const STAGES: OrderStatusValue[] = [...FLOW_STATUSES, "PARTIALLY_DELIVERED"];

async function ProductionContent({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;

  const user = await getCurrentUser();
  if (!user) return null;
  if (!can(user.role, "finance.view")) return <NoPermission />;

  const range = resolveRange(params);
  const active = await getActiveProduction(user.factoryId);
  const completed = await getCompleted(user.factoryId, range);

  const stageCount = (status: string) => active.filter((r) => r.status === status).length;
  const overdue = active.filter((r) => r.daysOverdue > 0).length;
  const urgent = active.filter((r) => r.priority === "URGENT").length;

  const averageDays =
    completed.length > 0
      ? completed.reduce((s, r) => s + r.daysToComplete, 0) / completed.length
      : null;
  const completedBoxes = completed.reduce((s, r) => s + r.boxes, 0);

  return (
    <div className="space-y-6">
      <ReportHeader title="Production Report" report="production" range={range} />
      <ReportFilters basePath="/reports/production" range={range} />

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-bold">Orders in production right now</h2>
          <p className="text-sm text-gray-500">This part shows today&apos;s situation, not the period.</p>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {STAGES.map((stage) => (
            <Stat key={stage} label={STATUS_LABELS[stage]} value={String(stageCount(stage))} />
          ))}
          <Stat label="Overdue" value={String(overdue)} tone={overdue > 0 ? "text-red-700" : ""} />
          <Stat label="Urgent" value={String(urgent)} tone={urgent > 0 ? "text-red-700" : ""} />
        </div>

        <div className="rounded-xl border bg-white p-4">
          {active.length === 0 ? (
            <p className="text-gray-500">Nothing in production right now.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-gray-500">
                    <th className="px-2 py-2 font-medium">Order</th>
                    <th className="px-2 py-2 font-medium">Customer</th>
                    <th className="px-2 py-2 font-medium">Stage</th>
                    <th className="px-2 py-2 font-medium">Delivery</th>
                    <th className="px-2 py-2 text-right font-medium">Overdue</th>
                    <th className="px-2 py-2 text-right font-medium">Boxes</th>
                  </tr>
                </thead>
                <tbody>
                  {active.slice(0, PAGE_ROWS).map((r) => (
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
                      <td className="px-2 py-2">{r.customer}</td>
                      <td className="px-2 py-2">
                        <StatusBadge status={STATUS_LABELS[r.status]} />
                      </td>
                      <td className="whitespace-nowrap px-2 py-2">
                        {formatDate(toDateOnly(r.deliveryDate))}
                      </td>
                      <td
                        className={`px-2 py-2 text-right ${
                          r.daysOverdue > 0 ? "font-semibold text-red-700" : "text-gray-400"
                        }`}
                      >
                        {r.daysOverdue > 0 ? `${r.daysOverdue} day${r.daysOverdue === 1 ? "" : "s"}` : "—"}
                      </td>
                      <td className="px-2 py-2 text-right">{r.boxes.toLocaleString("en-US")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold">Completed in this period</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          <Stat label="Orders completed" value={String(completed.length)} />
          <Stat label="Boxes delivered" value={completedBoxes.toLocaleString("en-US")} />
          <Stat
            label="Average days, order to delivery"
            value={averageDays === null ? "—" : averageDays.toFixed(1)}
          />
        </div>

        <div className="rounded-xl border bg-white p-4">
          {completed.length === 0 ? (
            <p className="text-gray-500">No orders were completed in this period.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-gray-500">
                    <th className="px-2 py-2 font-medium">Order</th>
                    <th className="px-2 py-2 font-medium">Customer</th>
                    <th className="px-2 py-2 font-medium">Ordered</th>
                    <th className="px-2 py-2 font-medium">Completed</th>
                    <th className="px-2 py-2 text-right font-medium">Days</th>
                    <th className="px-2 py-2 text-right font-medium">Boxes</th>
                  </tr>
                </thead>
                <tbody>
                  {completed.slice(0, PAGE_ROWS).map((r) => (
                    <tr key={r.orderId} className="border-b last:border-0">
                      <td className="px-2 py-2">
                        <Link href={`/orders/${r.orderId}`} className="underline">
                          {formatOrderNumber(r.orderNumber)}
                        </Link>
                      </td>
                      <td className="px-2 py-2">{r.customer}</td>
                      <td className="whitespace-nowrap px-2 py-2">
                        {formatDate(toDateOnly(r.orderDate))}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2">
                        {formatDate(toDateOnly(r.completedOn))}
                      </td>
                      <td className="px-2 py-2 text-right">{r.daysToComplete}</td>
                      <td className="px-2 py-2 text-right">{r.boxes.toLocaleString("en-US")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

export default function ProductionReportPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p className="text-gray-500">Loading report...</p>}>
      <ProductionContent searchParams={searchParams} />
    </Suspense>
  );
}
