import { Suspense } from "react";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { formatCents } from "@/lib/money";
import { formatDate, toDateOnly } from "@/lib/dates";
import { resolveRange, isSalesGroup, PAGE_ROWS, type SalesGroup } from "@/lib/reports";
import { getExpenseEntries, groupAmounts } from "@/lib/reports-money";
import { ReportHeader, ReportFilters, Stat, CappedWarning, NoPermission } from "../report-ui";
import { GroupToggle } from "../group-toggle";

type SearchParams = Promise<{ range?: string; from?: string; to?: string; by?: string }>;

async function ExpensesContent({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;

  const user = await getCurrentUser();
  if (!user) return null;
  if (!can(user.role, "finance.view")) return <NoPermission />;

  const range = resolveRange(params);
  const by: SalesGroup = isSalesGroup(params.by) ? params.by : "day";

  const { entries, capped } = await getExpenseEntries(user.factoryId, range);

  const total = entries.reduce((s, e) => s + e.amountCents, 0);
  const typed = entries.filter((e) => e.kind === "expense").reduce((s, e) => s + e.amountCents, 0);
  const raw = entries.filter((e) => e.kind === "purchase").reduce((s, e) => s + e.amountCents, 0);

  const categoryMap = new Map<string, { name: string; count: number; cents: number }>();
  for (const e of entries) {
    const row = categoryMap.get(e.category) ?? { name: e.category, count: 0, cents: 0 };
    row.count += 1;
    row.cents += e.amountCents;
    categoryMap.set(e.category, row);
  }
  const categories = Array.from(categoryMap.values()).sort((a, b) => b.cents - a.cents);

  const periods = groupAmounts(
    entries.map((e) => ({ date: e.date, cents: e.amountCents })),
    by
  );
  const shown = entries.slice(0, PAGE_ROWS);

  return (
    <div className="space-y-6">
      <ReportHeader title="Expenses Report" report="expenses" range={range} />
      <ReportFilters basePath="/reports/expenses" range={range} extra={{ by }} />

      {capped && <CappedWarning />}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total spent" value={formatCents(total)} />
        <Stat label="Expenses recorded" value={formatCents(typed)} />
        <Stat label="Raw materials (Inventory)" value={formatCents(raw)} />
        <Stat label="Entries" value={entries.length.toLocaleString("en-US")} />
      </div>

      <section className="rounded-xl border bg-white p-4">
        <h2 className="mb-3 text-lg font-bold">By category</h2>
        {categories.length === 0 ? (
          <p className="text-gray-500">No expenses in this period.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-gray-500">
                  <th className="px-2 py-2 font-medium">Category</th>
                  <th className="px-2 py-2 text-right font-medium">Entries</th>
                  <th className="px-2 py-2 text-right font-medium">Amount</th>
                  <th className="px-2 py-2 text-right font-medium">Share</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((c) => (
                  <tr key={c.name} className="border-b last:border-0">
                    <td className="px-2 py-2">
                      {c.name === "Raw Materials" ? "Raw Materials (from Inventory)" : c.name}
                    </td>
                    <td className="px-2 py-2 text-right">{c.count}</td>
                    <td className="px-2 py-2 text-right font-semibold">{formatCents(c.cents)}</td>
                    <td className="px-2 py-2 text-right text-gray-600">
                      {total > 0 ? Math.round((c.cents / total) * 100) : 0}%
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 font-bold">
                  <td className="px-2 py-2">Total</td>
                  <td className="px-2 py-2 text-right">{entries.length}</td>
                  <td className="px-2 py-2 text-right">{formatCents(total)}</td>
                  <td className="px-2 py-2" />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-xl border bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold">
            Spent {by === "day" ? "by day" : by === "week" ? "by week" : "by month"}
          </h2>
          <GroupToggle basePath="/reports/expenses" range={range} by={by} />
        </div>
        {periods.length === 0 ? (
          <p className="text-gray-500">No expenses in this period.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-gray-500">
                  <th className="px-2 py-2 font-medium">Period</th>
                  <th className="px-2 py-2 text-right font-medium">Entries</th>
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
            </table>
          </div>
        )}
      </section>

      <section className="rounded-xl border bg-white p-4">
        <h2 className="mb-3 text-lg font-bold">All entries in this period</h2>
        {shown.length === 0 ? (
          <p className="text-gray-500">No expenses in this period.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-gray-500">
                  <th className="px-2 py-2 font-medium">Date</th>
                  <th className="px-2 py-2 font-medium">Category</th>
                  <th className="px-2 py-2 font-medium">Description</th>
                  <th className="px-2 py-2 font-medium">Method</th>
                  <th className="px-2 py-2 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((e) => (
                  <tr key={`${e.kind}-${e.id}`} className="border-b last:border-0">
                    <td className="whitespace-nowrap px-2 py-2">{formatDate(toDateOnly(e.date))}</td>
                    <td className="px-2 py-2">{e.category}</td>
                    <td className="px-2 py-2">
                      {e.itemId ? (
                        <Link href={`/inventory/${e.itemId}`} className="underline">
                          {e.description}
                        </Link>
                      ) : (
                        e.description
                      )}
                      {e.detail && <span className="block text-xs text-gray-500">{e.detail}</span>}
                    </td>
                    <td className="px-2 py-2">{e.method}</td>
                    <td className="px-2 py-2 text-right font-semibold">{formatCents(e.amountCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {entries.length > PAGE_ROWS && (
          <p className="mt-2 text-sm text-gray-500">
            Showing the latest {PAGE_ROWS} of {entries.length} entries. The totals above include
            all of them. Download the CSV for the full list.
          </p>
        )}
      </section>
    </div>
  );
}

export default function ExpensesReportPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<p className="text-gray-500">Loading report...</p>}>
      <ExpensesContent searchParams={searchParams} />
    </Suspense>
  );
}
