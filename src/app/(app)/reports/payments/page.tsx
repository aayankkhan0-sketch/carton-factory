import { Suspense } from "react";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { formatCents } from "@/lib/money";
import { formatDate, toDateOnly } from "@/lib/dates";
import { formatOrderNumber } from "@/lib/orders";
import { PAYMENT_METHODS, METHOD_LABELS } from "@/lib/payments";
import { resolveRange, isSalesGroup, PAGE_ROWS, type SalesGroup } from "@/lib/reports";
import { getPaymentRows, getOutstanding, groupAmounts } from "@/lib/reports-money";
import { ReportHeader, ReportFilters, Stat, CappedWarning, NoPermission } from "../report-ui";
import { GroupToggle } from "../group-toggle";

type SearchParams = Promise<{ range?: string; from?: string; to?: string; by?: string }>;

async function PaymentsContent({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;

  const user = await getCurrentUser();
  if (!user) return null;
  if (!can(user.role, "finance.view")) return <NoPermission />;

  const range = resolveRange(params);
  const by: SalesGroup = isSalesGroup(params.by) ? params.by : "day";

  const { rows, capped } = await getPaymentRows(user.factoryId, range);
  const outstanding = await getOutstanding(user.factoryId);

  const total = rows.reduce((s, r) => s + r.amountCents, 0);
  const advance = rows.filter((r) => !r.orderId).reduce((s, r) => s + r.amountCents, 0);
  const average = rows.length > 0 ? Math.round(total / rows.length) : 0;
  const receivable = outstanding.reduce((s, r) => s + r.outstandingCents, 0);

  const byMethod = PAYMENT_METHODS.map((method) => {
    const matching = rows.filter((r) => r.method === method);
    return {
      method,
      count: matching.length,
      cents: matching.reduce((s, r) => s + r.amountCents, 0),
    };
  }).filter((m) => m.count > 0);

  const periods = groupAmounts(
    rows.map((r) => ({ date: r.date, cents: r.amountCents })),
    by
  );
  const shown = rows.slice(0, PAGE_ROWS);

  return (
    <div className="space-y-6">
      <ReportHeader title="Payments Report" report="payments" range={range} />
      <ReportFilters basePath="/reports/payments" range={range} extra={{ by }} />

      {capped && <CappedWarning />}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Money received" value={formatCents(total)} />
        <Stat label="Payments" value={rows.length.toLocaleString("en-US")} />
        <Stat label="Average payment" value={formatCents(average)} />
        <Stat label="Advance / on account" value={formatCents(advance)} />
      </div>

      <section className="rounded-xl border bg-white p-4">
        <h2 className="mb-3 text-lg font-bold">By payment method</h2>
        {byMethod.length === 0 ? (
          <p className="text-gray-500">No payments in this period.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-gray-500">
                  <th className="px-2 py-2 font-medium">Method</th>
                  <th className="px-2 py-2 text-right font-medium">Payments</th>
                  <th className="px-2 py-2 text-right font-medium">Amount</th>
                  <th className="px-2 py-2 text-right font-medium">Share</th>
                </tr>
              </thead>
              <tbody>
                {byMethod.map((m) => (
                  <tr key={m.method} className="border-b last:border-0">
                    <td className="px-2 py-2">{METHOD_LABELS[m.method]}</td>
                    <td className="px-2 py-2 text-right">{m.count}</td>
                    <td className="px-2 py-2 text-right font-semibold">{formatCents(m.cents)}</td>
                    <td className="px-2 py-2 text-right text-gray-600">
                      {total > 0 ? Math.round((m.cents / total) * 100) : 0}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-xl border bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold">
            Received {by === "day" ? "by day" : by === "week" ? "by week" : "by month"}
          </h2>
          <GroupToggle basePath="/reports/payments" range={range} by={by} />
        </div>
        {periods.length === 0 ? (
          <p className="text-gray-500">No payments in this period.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-gray-500">
                  <th className="px-2 py-2 font-medium">Period</th>
                  <th className="px-2 py-2 text-right font-medium">Payments</th>
                  <th className="px-2 py-2 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                {periods.map((p) => (
                  <tr key={p.key} className="border-b last:border-0">
                    <td className="px-2 py-2">{p.label}</td>
                    <td className="px-2 py-2 text-right">{p.count}</td>
                    <td className="px-2 py-2 text-right font-semibold">{formatCents(p.totalCents)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 font-bold">
                  <td className="px-2 py-2">Total</td>
                  <td className="px-2 py-2 text-right">{rows.length}</td>
                  <td className="px-2 py-2 text-right">{formatCents(total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-xl border bg-white p-4">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold">Outstanding customer balances</h2>
          <a
            href="/reports/csv/outstanding"
            className="no-print text-sm text-blue-700 underline"
          >
            Download CSV
          </a>
        </div>
        <p className="mb-3 text-sm text-gray-500">
          This part shows who owes you money <span className="font-semibold">today</span>, not
          only in the period.
        </p>

        <p className="mb-3 rounded-lg bg-red-50 p-3 text-lg font-bold text-red-800">
          Total receivables: {formatCents(receivable)}
          <span className="ml-2 text-sm font-normal">
            from {outstanding.length} customer{outstanding.length === 1 ? "" : "s"}
          </span>
        </p>

        {outstanding.length === 0 ? (
          <p className="text-gray-500">No customer owes you money right now.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-gray-500">
                  <th className="px-2 py-2 font-medium">Customer</th>
                  <th className="px-2 py-2 font-medium">Phone</th>
                  <th className="px-2 py-2 text-right font-medium">Sales</th>
                  <th className="px-2 py-2 text-right font-medium">Paid</th>
                  <th className="px-2 py-2 text-right font-medium">Outstanding</th>
                </tr>
              </thead>
              <tbody>
                {outstanding.slice(0, 100).map((c) => (
                  <tr key={c.customerId} className="border-b last:border-0">
                    <td className="px-2 py-2">
                      <Link href={`/customers/${c.customerId}`} className="underline">
                        {c.name}
                      </Link>
                      {c.companyName && <span className="text-gray-500"> · {c.companyName}</span>}
                    </td>
                    <td className="whitespace-nowrap px-2 py-2">{c.phone ?? c.whatsapp ?? "—"}</td>
                    <td className="px-2 py-2 text-right">{formatCents(c.salesCents)}</td>
                    <td className="px-2 py-2 text-right">{formatCents(c.paidCents)}</td>
                    <td className="px-2 py-2 text-right font-semibold text-red-700">
                      {formatCents(c.outstandingCents)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-xl border bg-white p-4">
        <h2 className="mb-3 text-lg font-bold">Payments in this period</h2>
        {shown.length === 0 ? (
          <p className="text-gray-500">No payments in this period.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-gray-500">
                  <th className="px-2 py-2 font-medium">Date</th>
                  <th className="px-2 py-2 font-medium">Customer</th>
                  <th className="px-2 py-2 font-medium">Order</th>
                  <th className="px-2 py-2 font-medium">Method</th>
                  <th className="px-2 py-2 font-medium">Reference</th>
                  <th className="px-2 py-2 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id} className="border-b last:border-0">
                    <td className="whitespace-nowrap px-2 py-2">{formatDate(toDateOnly(r.date))}</td>
                    <td className="px-2 py-2">
                      <Link href={`/customers/${r.customerId}`} className="underline">
                        {r.customer}
                      </Link>
                    </td>
                    <td className="px-2 py-2">
                      {r.orderId && r.orderNumber ? (
                        <Link href={`/orders/${r.orderId}`} className="underline">
                          {formatOrderNumber(r.orderNumber)}
                        </Link>
                      ) : (
                        <span className="text-gray-500">Advance</span>
                      )}
                    </td>
                    <td className="px-2 py-2">{METHOD_LABELS[r.method]}</td>
                    <td className="px-2 py-2">{r.referenceNo ?? "—"}</td>
                    <td className="px-2 py-2 text-right font-semibold">{formatCents(r.amountCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {rows.length > PAGE_ROWS && (
          <p className="mt-2 text-sm text-gray-500">
            Showing the latest {PAGE_ROWS} of {rows.length} payments. The totals above include all
            of them. Download the CSV for the full list.
          </p>
        )}
      </section>
    </div>
  );
}

export default function PaymentsReportPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p className="text-gray-500">Loading report...</p>}>
      <PaymentsContent searchParams={searchParams} />
    </Suspense>
  );
}
