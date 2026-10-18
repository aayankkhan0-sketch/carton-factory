import { Suspense } from "react";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { getCustomerBalances } from "@/lib/balances";
import { formatCents } from "@/lib/money";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type SearchParams = Promise<{ q?: string }>;

async function OutstandingContent({ searchParams }: { searchParams: SearchParams }) {
  const { q } = await searchParams;
  const query = (q ?? "").trim().toLowerCase();

  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "payments.view")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to view balances.
      </p>
    );
  }

  const balances = await getCustomerBalances(user.factoryId);
  const owing = Array.from(balances.values()).filter((b) => b.outstandingCents > 0);
  const totalReceivable = owing.reduce((sum, b) => sum + b.outstandingCents, 0);

  const customers = await prisma.customer.findMany({
    where: { factoryId: user.factoryId, id: { in: owing.map((b) => b.customerId) } },
    select: {
      id: true,
      name: true,
      companyName: true,
      phone: true,
      whatsapp: true,
      archivedAt: true,
    },
  });
  const customerById = new Map(customers.map((c) => [c.id, c]));

  const rows = owing
    .map((b) => ({ balance: b, customer: customerById.get(b.customerId) }))
    .filter(
      (r): r is { balance: typeof r.balance; customer: NonNullable<typeof r.customer> } =>
        !!r.customer
    )
    .filter(
      (r) =>
        !query ||
        r.customer.name.toLowerCase().includes(query) ||
        (r.customer.companyName ?? "").toLowerCase().includes(query)
    )
    .sort((a, b) => b.balance.outstandingCents - a.balance.outstandingCents);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-red-200 bg-red-50 p-4">
        <p className="text-sm text-red-800">Total receivables</p>
        <p className="text-3xl font-bold text-red-800">{formatCents(totalReceivable)}</p>
        <p className="text-sm text-red-800">
          owed by {owing.length} customer{owing.length === 1 ? "" : "s"}
        </p>
      </div>

      <form action="/payments/outstanding" className="flex flex-wrap gap-2">
        <Input
          name="q"
          defaultValue={q ?? ""}
          placeholder="Search customer name or company"
          className="h-11 min-w-0 flex-1 text-base"
        />
        <Button type="submit" className="h-11 bg-blue-600 px-5 hover:bg-blue-700">
          Search
        </Button>
        {query && (
          <Link
            href="/payments/outstanding"
            className="inline-flex h-11 items-center px-3 text-sm text-gray-600 underline"
          >
            Clear
          </Link>
        )}
      </form>

      {rows.length === 0 ? (
        <div className="rounded-xl border bg-white p-8 text-center text-gray-500">
          {query
            ? "No customers found."
            : "No customer owes you money right now."}
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map(({ balance, customer }) => (
            <div key={customer.id} className="rounded-xl border bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <Link href={`/customers/${customer.id}`} className="text-lg font-semibold underline">
                    {customer.name}
                  </Link>
                  {customer.archivedAt && (
                    <span className="ml-2 rounded-full bg-gray-200 px-2 py-0.5 text-xs font-medium text-gray-700">
                      Archived
                    </span>
                  )}
                  {customer.companyName && <p className="text-gray-600">{customer.companyName}</p>}
                  <div className="mt-1 flex flex-wrap gap-x-4 text-sm text-gray-600">
                    {customer.phone && (
                      <a href={`tel:${customer.phone}`} className="text-blue-700 underline">
                        {customer.phone}
                      </a>
                    )}
                    {customer.whatsapp && <span>WhatsApp: {customer.whatsapp}</span>}
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-sm text-gray-500">Outstanding</p>
                  <p className="text-xl font-bold text-red-700">
                    {formatCents(balance.outstandingCents)}
                  </p>
                </div>
              </div>
              <p className="mt-2 text-sm text-gray-600">
                Sales {formatCents(balance.salesCents)} · Paid {formatCents(balance.paidCents)}
              </p>
              <Link
                href={`/payments/new?customer=${customer.id}`}
                className="mt-3 inline-flex h-11 items-center rounded-md bg-blue-600 px-5 text-base font-medium text-white hover:bg-blue-700"
              >
                Record Payment
              </Link>
            </div>
          ))}
        </div>
      )}

      <p className="text-sm text-gray-500">
        Customers who have paid in advance are not subtracted from other customers&apos; balances.
      </p>
    </div>
  );
}

export default function OutstandingPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="space-y-6">
      <div>
        <Link href="/payments" className="text-sm text-gray-600 underline">
          ← Back to Payments
        </Link>
        <h1 className="mt-2 text-2xl font-bold">Outstanding Balances</h1>
      </div>
      <Suspense fallback={<p className="text-gray-500">Loading balances...</p>}>
        <OutstandingContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

