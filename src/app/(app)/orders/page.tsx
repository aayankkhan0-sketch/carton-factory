import { Suspense } from "react";
import Link from "next/link";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ORDER_STATUSES,
  STATUS_LABELS,
  CLOSED_STATUSES,
  formatOrderNumber,
  type OrderStatusValue,
} from "@/lib/orders";
import { isReceived } from "@/lib/outsourcing";
import { todayInKarachi, formatDate, dateKey } from "@/lib/dates";
import { formatCents, lineTotalCents } from "@/lib/money";

type SearchParams = Promise<{ q?: string; status?: string }>;

async function OrderList({ searchParams }: { searchParams: SearchParams }) {
  const { q, status } = await searchParams;
  const query = (q ?? "").trim();

  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "orders.view")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to view orders.
      </p>
    );
  }

  const showRates = can(user.role, "orders.viewRates");
  const today = todayInKarachi();

  const filter: string = ORDER_STATUSES.includes(status as OrderStatusValue)
    ? (status as string)
    : status === "all"
    ? "all"
    : "active";

  const where: Prisma.OrderWhereInput = { factoryId: user.factoryId };

  if (filter === "active") {
    where.status = { notIn: CLOSED_STATUSES };
  } else if (filter !== "all") {
    where.status = filter as OrderStatusValue;
  }

  if (query) {
    const conditions: Prisma.OrderWhereInput[] = [
      { customer: { name: { contains: query, mode: "insensitive" } } },
      { customer: { companyName: { contains: query, mode: "insensitive" } } },
      { manufacturer: { name: { contains: query, mode: "insensitive" } } },
    ];
    const numberMatch = /^(?:ord-?)?(\d{1,9})$/i.exec(query);
    if (numberMatch) {
      conditions.push({ orderNumber: Number(numberMatch[1]) });
    }
    where.OR = conditions;
  }

  const orders = await prisma.order.findMany({
    where,
    orderBy: { orderNumber: "desc" },
    take: 100,
    include: {
      customer: { select: { name: true, companyName: true } },
      manufacturer: { select: { name: true } },
      items: { select: { quantity: true, rate: true } },
    },
  });

  const chipHref = (value: string) => {
    const params = new URLSearchParams();
    if (value !== "active") params.set("status", value);
    if (query) params.set("q", query);
    const text = params.toString();
    return text ? `/orders?${text}` : "/orders";
  };

  const chips: { value: string; label: string }[] = [
    { value: "active", label: "Active" },
    { value: "all", label: "All" },
    ...ORDER_STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] })),
  ];

  return (
    <div className="space-y-4">
      <form action="/orders" className="flex flex-wrap gap-2">
        {filter !== "active" && <input type="hidden" name="status" value={filter} />}
        <Input
          name="q"
          defaultValue={query}
          placeholder="Search order no., customer or factory"
          className="h-11 min-w-0 flex-1 text-base"
        />
        <Button type="submit" className="h-11 bg-blue-600 px-5 hover:bg-blue-700">
          Search
        </Button>
        {query && (
          <Link
            href={chipHref(filter)}
            className="inline-flex h-11 items-center px-3 text-sm text-gray-600 underline"
          >
            Clear
          </Link>
        )}
      </form>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {chips.map((chip) => (
          <Link
            key={chip.value}
            href={chipHref(chip.value)}
            className={`whitespace-nowrap rounded-full border px-4 py-2 text-sm font-medium ${
              filter === chip.value
                ? "border-blue-600 bg-blue-600 text-white"
                : "bg-white text-gray-700 hover:bg-gray-100"
            }`}
          >
            {chip.label}
          </Link>
        ))}
      </div>

      <p className="text-sm text-gray-500">
        {orders.length} order{orders.length === 1 ? "" : "s"}
        {query ? ` matching "${query}"` : ""}
      </p>

      {orders.length === 0 ? (
        <div className="rounded-xl border bg-white p-8 text-center text-gray-500">
          {query || filter !== "active"
            ? "No orders found. Try a different search or filter."
            : "No orders yet. Click New Order to create your first one."}
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((o) => {
            const totalQuantity = o.items.reduce((s, i) => s + i.quantity, 0);
            const totalCents = o.items.reduce(
              (s, i) => s + lineTotalCents(i.quantity, i.rate),
              0
            );
            const overdue =
              !CLOSED_STATUSES.includes(o.status) && dateKey(o.deliveryDate) < today;
            const withFactory =
              !!o.manufacturer && !isReceived(o.status) && o.status !== "CANCELLED";

            return (
              <Link
                key={o.id}
                href={`/orders/${o.id}`}
                className="block rounded-xl border bg-white p-4 hover:border-blue-600"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm text-gray-500">{formatOrderNumber(o.orderNumber)}</p>
                    <p className="text-lg font-semibold">{o.customer.name}</p>
                    {o.customer.companyName && (
                      <p className="text-gray-600">{o.customer.companyName}</p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <StatusBadge status={STATUS_LABELS[o.status]} />
                    <div className="flex flex-wrap justify-end gap-1">
                      {withFactory && o.manufacturer && (
                        <span className="rounded-full bg-purple-100 px-2 py-1 text-xs font-bold text-purple-800">
                          With {o.manufacturer.name}
                        </span>
                      )}
                      {o.priority === "URGENT" && (
                        <span className="rounded-full bg-red-600 px-2 py-1 text-xs font-bold text-white">
                          URGENT
                        </span>
                      )}
                      {overdue && (
                        <span className="rounded-full bg-orange-600 px-2 py-1 text-xs font-bold text-white">
                          OVERDUE
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-gray-600">
                  <span>{totalQuantity.toLocaleString("en-US")} boxes</span>
                  <span>Delivery: {formatDate(o.deliveryDate)}</span>
                  {showRates && (
                    <span className="font-semibold text-gray-900">{formatCents(totalCents)}</span>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function OrdersPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Orders</h1>
        <Link
          href="/orders/new"
          className="inline-flex h-11 items-center rounded-md bg-blue-600 px-5 text-base font-medium text-white hover:bg-blue-700"
        >
          New Order
        </Link>
      </div>

      <Suspense fallback={<p className="text-gray-500">Loading orders...</p>}>
        <OrderList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
