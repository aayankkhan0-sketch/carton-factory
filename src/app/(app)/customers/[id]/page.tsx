import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { StatusBadge } from "@/components/status-badge";
import { STATUS_LABELS, formatOrderNumber } from "@/lib/orders";
import { METHOD_LABELS } from "@/lib/payments";
import { getCustomerBalances } from "@/lib/balances";
import { formatDate } from "@/lib/dates";
import { formatCents, lineTotalCents, toCents } from "@/lib/money";
import { archiveCustomer, restoreCustomer } from "../actions";
import { ArchiveButton } from "../archive-button";

async function Profile({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const user = await getCurrentUser();
  if (!user) return null;

  const customer = await prisma.customer.findFirst({
    where: { id, factoryId: user.factoryId },
  });
  if (!customer) notFound();

  const orders = await prisma.order.findMany({
    where: { customerId: customer.id, factoryId: user.factoryId },
    orderBy: { orderNumber: "desc" },
    select: {
      id: true,
      orderNumber: true,
      status: true,
      deliveryDate: true,
      items: { select: { quantity: true, rate: true } },
    },
  });

  const canSeeMoney = can(user.role, "finance.view");
  const canSeePayments = can(user.role, "payments.view");

  const balances = canSeeMoney
    ? await getCustomerBalances(user.factoryId, customer.id)
    : null;
  const balance = balances?.get(customer.id) ?? {
    customerId: customer.id,
    salesCents: 0,
    paidCents: 0,
    outstandingCents: 0,
  };

  const paidByOrder = new Map<string, number>();
  if (canSeeMoney) {
    const paidRows = await prisma.payment.groupBy({
      by: ["orderId"],
      where: {
        factoryId: user.factoryId,
        customerId: customer.id,
        voidedAt: null,
        orderId: { not: null },
      },
      _sum: { amount: true },
    });
    for (const row of paidRows) {
      if (row.orderId) paidByOrder.set(row.orderId, toCents(row._sum.amount?.toString() ?? "0"));
    }
  }

  const payments = canSeePayments
    ? await prisma.payment.findMany({
        where: { customerId: customer.id, factoryId: user.factoryId },
        orderBy: [{ paymentDate: "desc" }, { createdAt: "desc" }],
        take: 20,
        include: { order: { select: { id: true, orderNumber: true } } },
      })
    : [];

  const countedOrders = orders.filter((o) => o.status !== "CANCELLED");
  const shownOrders = orders.slice(0, 50);

  const canEdit = can(user.role, "customers.edit");
  const canArchive = can(user.role, "customers.archive");
  const canRecord = can(user.role, "payments.create");

  const owes = balance.outstandingCents > 0;
  const credit = balance.outstandingCents < 0;

  const stat = (label: string, value: string, tone = "") => (
    <div key={label} className="rounded-xl border bg-white p-4">
      <p className="text-sm text-gray-500">{label}</p>
      <p className={`mt-1 text-xl font-bold ${tone}`}>{value}</p>
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <Link href="/customers" className="text-sm text-gray-600 underline">
          ← Back to Customers
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold">{customer.name}</h1>
          {customer.archivedAt && (
            <span className="rounded-full bg-gray-200 px-3 py-1 text-sm font-medium text-gray-700">
              Archived
            </span>
          )}
        </div>
        {customer.companyName && <p className="text-gray-600">{customer.companyName}</p>}
      </div>

      {(canEdit || canArchive || canRecord) && (
        <div className="flex flex-wrap gap-3">
          {canRecord && (
            <Link
              href={`/payments/new?customer=${customer.id}`}
              className="inline-flex h-11 items-center rounded-md bg-blue-600 px-5 text-base font-medium text-white hover:bg-blue-700"
            >
              Record Payment
            </Link>
          )}
          {canEdit && (
            <Link
              href={`/customers/${customer.id}/edit`}
              className="inline-flex h-11 items-center rounded-md border px-5 text-base font-medium hover:bg-gray-100"
            >
              Edit
            </Link>
          )}
          {canArchive && !customer.archivedAt && (
            <ArchiveButton action={archiveCustomer.bind(null, customer.id)} />
          )}
          {canArchive && customer.archivedAt && (
            <form action={restoreCustomer.bind(null, customer.id)}>
              <button
                type="submit"
                className="inline-flex h-11 items-center rounded-md bg-blue-600 px-5 text-base font-medium text-white hover:bg-blue-700"
              >
                Restore Customer
              </button>
            </form>
          )}
        </div>
      )}

      <section className="rounded-xl border bg-white p-4">
        <h2 className="mb-3 text-lg font-bold">Details</h2>
        <dl className="space-y-3 text-base">
          <div>
            <dt className="text-sm text-gray-500">Phone</dt>
            <dd>
              {customer.phone ? (
                <a href={`tel:${customer.phone}`} className="text-blue-700 underline">
                  {customer.phone}
                </a>
              ) : (
                "—"
              )}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-gray-500">WhatsApp</dt>
            <dd>{customer.whatsapp ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-sm text-gray-500">Address</dt>
            <dd className="whitespace-pre-line">{customer.address ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-sm text-gray-500">Notes</dt>
            <dd className="whitespace-pre-line">{customer.notes ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-sm text-gray-500">Date added</dt>
            <dd>
              {customer.createdAt.toLocaleDateString("en-GB", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </dd>
          </div>
        </dl>
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stat("Total Orders", String(countedOrders.length))}
        {canSeeMoney && stat("Total Sales", formatCents(balance.salesCents))}
        {canSeeMoney && stat("Total Paid", formatCents(balance.paidCents))}
        {canSeeMoney &&
          (credit
            ? stat("Advance / Credit", formatCents(-balance.outstandingCents), "text-green-700")
            : stat("Outstanding", formatCents(balance.outstandingCents), owes ? "text-red-700" : ""))}
      </div>
      {canSeeMoney && (
        <p className="-mt-3 text-sm text-gray-500">
          Total Orders and Total Sales do not include cancelled orders. Total Paid includes advance
          payments and any payments received on cancelled orders.
        </p>
      )}

      <section className="rounded-xl border bg-white p-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold">Order History</h2>
          {!customer.archivedAt && can(user.role, "orders.create") && (
            <Link href="/orders/new" className="text-sm text-blue-700 underline">
              New order
            </Link>
          )}
        </div>
        {shownOrders.length === 0 ? (
          <p className="text-gray-500">No orders yet.</p>
        ) : (
          <div className="space-y-3">
            {shownOrders.map((o) => {
              const total = o.items.reduce((s, i) => s + lineTotalCents(i.quantity, i.rate), 0);
              const boxes = o.items.reduce((s, i) => s + i.quantity, 0);
              const paid = paidByOrder.get(o.id) ?? 0;
              const balanceCents = total - paid;
              return (
                <Link
                  key={o.id}
                  href={`/orders/${o.id}`}
                  className="flex items-start justify-between gap-3 border-b pb-3 last:border-0 last:pb-0"
                >
                  <div>
                    <p className="font-semibold text-blue-700">{formatOrderNumber(o.orderNumber)}</p>
                    <p className="text-sm text-gray-600">
                      {boxes.toLocaleString("en-US")} boxes · Delivery {formatDate(o.deliveryDate)}
                    </p>
                    {canSeeMoney && (
                      <p className="text-sm font-medium text-gray-900">
                        {formatCents(total)}
                        {o.status !== "CANCELLED" && (
                          <span
                            className={`ml-2 ${
                              balanceCents > 0 ? "text-red-700" : "text-green-700"
                            }`}
                          >
                            {balanceCents > 0
                              ? `Balance ${formatCents(balanceCents)}`
                              : balanceCents === 0
                              ? "Paid in full"
                              : `Overpaid ${formatCents(-balanceCents)}`}
                          </span>
                        )}
                      </p>
                    )}
                  </div>
                  <StatusBadge status={STATUS_LABELS[o.status]} />
                </Link>
              );
            })}
            {orders.length > shownOrders.length && (
              <p className="text-sm text-gray-500">Showing the latest 50 orders.</p>
            )}
          </div>
        )}
      </section>

      {canSeePayments && (
        <section className="rounded-xl border bg-white p-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold">Payment History</h2>
            <Link
              href={`/payments?q=${encodeURIComponent(customer.name)}`}
              className="text-sm text-blue-700 underline"
            >
              See all payments
            </Link>
          </div>
          {payments.length === 0 ? (
            <p className="text-gray-500">No payments yet.</p>
          ) : (
            <div className="space-y-3">
              {payments.map((p) => {
                const voided = !!p.voidedAt;
                return (
                  <div
                    key={p.id}
                    className={`border-b pb-3 last:border-0 last:pb-0 ${
                      voided ? "text-gray-400 line-through" : ""
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="font-semibold">{formatCents(toCents(p.amount.toString()))}</p>
                      <p className="text-sm">{formatDate(p.paymentDate)}</p>
                    </div>
                    <p className="text-sm">
                      {METHOD_LABELS[p.method]}
                      {p.referenceNo ? ` · Ref: ${p.referenceNo}` : ""} ·{" "}
                      {p.order ? formatOrderNumber(p.order.orderNumber) : "Advance / on account"}
                      {voided ? " · VOIDED" : ""}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

export default function CustomerProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<p className="text-gray-500">Loading customer...</p>}>
      <Profile params={params} />
    </Suspense>
  );
}

