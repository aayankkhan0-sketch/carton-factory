import { Suspense } from "react";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { StatusBadge } from "@/components/status-badge";
import { StockBadge } from "@/components/stock-badge";
import {
  STATUS_LABELS,
  FLOW_STATUSES,
  formatOrderNumber,
  type OrderStatusValue,
} from "@/lib/orders";
import { todayInKarachi, toDateOnly, formatDate, dayDiff } from "@/lib/dates";
import { formatCents, lineTotalCents, toCents } from "@/lib/money";
import { getCustomerBalances } from "@/lib/balances";
import { sumPurchasesCents } from "@/lib/purchases";
import { stockStatus, formatQty } from "@/lib/inventory";

const IN_PRODUCTION: OrderStatusValue[] = ["CUTTING", "PRINTING", "PASTING", "QUALITY_CHECK"];
const QUEUE: OrderStatusValue[] = [...FLOW_STATUSES, "PARTIALLY_DELIVERED"];

async function getReceivables(factoryId: string) {
  const balances = await getCustomerBalances(factoryId);
  let totalCents = 0;
  let customers = 0;
  for (const balance of balances.values()) {
    if (balance.outstandingCents > 0) {
      totalCents += balance.outstandingCents;
      customers += 1;
    }
  }
  return { totalCents, customers };
}

async function getLowStock(factoryId: string) {
  const items = await prisma.inventoryItem.findMany({
    where: { factoryId, archivedAt: null },
    select: { id: true, name: true, unit: true, minStock: true },
    take: 500,
  });

  const sums = await prisma.inventoryTransaction.groupBy({
    by: ["itemId"],
    where: { factoryId, voidedAt: null, itemId: { in: items.map((i) => i.id) } },
    _sum: { quantityChange: true },
  });
  const stockById = new Map(
    sums.map((s) => [s.itemId, Number(s._sum.quantityChange?.toString() ?? "0")])
  );

  return items
    .map((item) => {
      const current = stockById.get(item.id) ?? 0;
      const minimum = Number(item.minStock.toString());
      return { item, current, minimum, status: stockStatus(current, minimum) };
    })
    .filter((row) => row.status !== "OK")
    .sort((a, b) => a.current - b.current);
}

function StatCard({
  label,
  value,
  href,
  tone = "",
}: {
  label: string;
  value: string;
  href: string;
  tone?: string;
}) {
  return (
    <Link href={href} className="rounded-xl border bg-white p-4 hover:border-blue-600">
      <p className="text-sm text-gray-500">{label}</p>
      <p className={`mt-1 text-xl font-bold md:text-2xl ${tone}`}>{value}</p>
    </Link>
  );
}

async function DashboardContent() {
  const user = await getCurrentUser();
  if (!user) return null;

  const factoryId = user.factoryId;
  const today = todayInKarachi();
  const todayDate = toDateOnly(today);

  const [
    statusGroups,
    salesOrders,
    paymentSum,
    receivables,
    expenseSum,
    purchaseCents,
    recentOrders,
    queueOrders,
    lowStock,
  ] = await Promise.all([
    prisma.order.groupBy({
      by: ["status"],
      where: { factoryId },
      _count: { _all: true },
    }),
    prisma.order.findMany({
      where: { factoryId, orderDate: todayDate, status: { not: "CANCELLED" } },
      select: { items: { select: { quantity: true, rate: true } } },
    }),
    prisma.payment.aggregate({
      where: { factoryId, voidedAt: null, paymentDate: todayDate },
      _sum: { amount: true },
    }),
    getReceivables(factoryId),
    prisma.expense.aggregate({
      where: { factoryId, voidedAt: null, expenseDate: todayDate },
      _sum: { amount: true },
    }),
    sumPurchasesCents(factoryId, { from: todayDate, to: todayDate }),
    prisma.order.findMany({
      where: { factoryId, status: { not: "CANCELLED" } },
      orderBy: { orderNumber: "desc" },
      take: 5,
      include: {
        customer: { select: { name: true } },
        items: { select: { quantity: true } },
      },
    }),
    prisma.order.findMany({
      where: { factoryId, status: { in: QUEUE } },
      orderBy: [{ priority: "desc" }, { deliveryDate: "asc" }, { orderNumber: "asc" }],
      take: 6,
      include: { customer: { select: { name: true } } },
    }),
    getLowStock(factoryId),
  ]);

  const counts = new Map<string, number>(statusGroups.map((g) => [g.status, g._count._all]));
  const count = (status: string) => counts.get(status) ?? 0;

  const totalOrders = statusGroups
    .filter((g) => g.status !== "CANCELLED")
    .reduce((sum, g) => sum + g._count._all, 0);
  const pending = count("PENDING");
  const inProduction = IN_PRODUCTION.reduce((sum, s) => sum + count(s), 0);
  const completed = count("DELIVERED");

  const salesCents = salesOrders.reduce(
    (sum, o) => sum + o.items.reduce((s, i) => s + lineTotalCents(i.quantity, i.rate), 0),
    0
  );
  const paymentsCents = toCents(paymentSum._sum.amount?.toString() ?? "0");
  const expensesCents = toCents(expenseSum._sum.amount?.toString() ?? "0") + purchaseCents;

  const dateText = new Date(today + "T00:00:00.000Z").toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-sm text-gray-500">{dateText}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard label="Total Orders" value={String(totalOrders)} href="/orders?status=all" />
        <StatCard label="Pending Orders" value={String(pending)} href="/orders?status=PENDING" />
        <StatCard label="In Production" value={String(inProduction)} href="/production" />
        <StatCard
          label="Completed Orders"
          value={String(completed)}
          href="/orders?status=DELIVERED"
        />
        <StatCard label="Today's Sales" value={formatCents(salesCents)} href="/orders?status=all" />
        <StatCard label="Today's Payments" value={formatCents(paymentsCents)} href="/payments" />
        <StatCard
          label="Total Receivables"
          value={formatCents(receivables.totalCents)}
          href="/payments/outstanding"
          tone={receivables.totalCents > 0 ? "text-red-700" : ""}
        />
        <StatCard label="Today's Expenses" value={formatCents(expensesCents)} href="/expenses" />
        <StatCard
          label="Low Stock Items"
          value={String(lowStock.length)}
          href="/inventory?category=low"
          tone={lowStock.length > 0 ? "text-red-700" : ""}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border bg-white p-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold">Recent Orders</h2>
            <Link href="/orders" className="text-sm text-blue-700 underline">
              All orders
            </Link>
          </div>
          {recentOrders.length === 0 ? (
            <p className="text-gray-500">No orders yet.</p>
          ) : (
            <div className="space-y-3">
              {recentOrders.map((o) => (
                <Link
                  key={o.id}
                  href={`/orders/${o.id}`}
                  className="flex items-start justify-between gap-3 border-b pb-3 last:border-0 last:pb-0"
                >
                  <div>
                    <p className="font-semibold">{o.customer.name}</p>
                    <p className="text-sm text-gray-500">
                      {formatOrderNumber(o.orderNumber)} ·{" "}
                      {o.items.reduce((s, i) => s + i.quantity, 0).toLocaleString("en-US")} boxes
                    </p>
                    <p className="text-sm text-gray-500">Delivery: {formatDate(o.deliveryDate)}</p>
                  </div>
                  <StatusBadge status={STATUS_LABELS[o.status]} />
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border bg-white p-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-lg font-bold">Production Queue</h2>
            <Link href="/production" className="text-sm text-blue-700 underline">
              Open queue
            </Link>
          </div>
          {queueOrders.length === 0 ? (
            <p className="text-gray-500">Nothing in production right now.</p>
          ) : (
            <div className="space-y-3">
              {queueOrders.map((o) => {
                const diff = dayDiff(o.deliveryDate, today);
                return (
                  <Link
                    key={o.id}
                    href={`/orders/${o.id}`}
                    className="flex items-start justify-between gap-3 border-b pb-3 last:border-0 last:pb-0"
                  >
                    <div>
                      <p className="font-semibold">{o.customer.name}</p>
                      <p className="text-sm text-gray-500">{formatOrderNumber(o.orderNumber)}</p>
                      <p
                        className={`text-sm ${
                          diff < 0 ? "font-medium text-red-700" : "text-gray-500"
                        }`}
                      >
                        {diff < 0
                          ? `Overdue by ${-diff} day${-diff === 1 ? "" : "s"}`
                          : diff === 0
                          ? "Due today"
                          : `Due ${formatDate(o.deliveryDate)}`}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      {o.priority === "URGENT" && (
                        <span className="rounded-full bg-red-600 px-2 py-1 text-xs font-bold text-white">
                          URGENT
                        </span>
                      )}
                      <StatusBadge status={STATUS_LABELS[o.status]} />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <section
        className={`rounded-xl border p-4 ${
          lowStock.length > 0 ? "border-red-200 bg-red-50" : "bg-white"
        }`}
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className={`text-lg font-bold ${lowStock.length > 0 ? "text-red-800" : ""}`}>
            Low Stock
          </h2>
          <Link href="/inventory" className="text-sm text-blue-700 underline">
            Inventory
          </Link>
        </div>
        {lowStock.length === 0 ? (
          <p className="text-gray-500">All stock levels are fine.</p>
        ) : (
          <div className="space-y-2">
            {lowStock.slice(0, 5).map(({ item, current, minimum, status }) => (
              <Link
                key={item.id}
                href={`/inventory/${item.id}`}
                className="flex flex-wrap items-center justify-between gap-2"
              >
                <span className="font-medium">{item.name}</span>
                <span className="flex items-center gap-3">
                  <span>
                    {formatQty(current, item.unit)}{" "}
                    <span className="text-sm text-gray-500">
                      (minimum {formatQty(minimum, item.unit)})
                    </span>
                  </span>
                  <StockBadge status={status} />
                </span>
              </Link>
            ))}
            {lowStock.length > 5 && (
              <p className="text-sm text-gray-600">+ {lowStock.length - 5} more</p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<p className="text-gray-500">Loading dashboard...</p>}>
      <DashboardContent />
    </Suspense>
  );
}
