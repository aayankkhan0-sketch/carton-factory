import { Suspense } from "react";
import Link from "next/link";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatChallanNumber } from "@/lib/challans";
import { formatOrderNumber } from "@/lib/orders";
import { formatDate } from "@/lib/dates";

type SearchParams = Promise<{ q?: string; voided?: string }>;

async function ChallanList({ searchParams }: { searchParams: SearchParams }) {
  const { q, voided } = await searchParams;
  const query = (q ?? "").trim();
  const showVoided = voided === "1";

  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "orders.view")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to view challans.
      </p>
    );
  }

  const where: Prisma.DeliveryWhereInput = {
    factoryId: user.factoryId,
    challanNumber: { not: null },
  };
  if (!showVoided) where.voidedAt = null;

  if (query) {
    const conditions: Prisma.DeliveryWhereInput[] = [
      { order: { customer: { name: { contains: query, mode: "insensitive" } } } },
      { driver: { name: { contains: query, mode: "insensitive" } } },
      { vehicleNumber: { contains: query, mode: "insensitive" } },
    ];
    const challanMatch = /^(?:ch-?)?(\d{1,9})$/i.exec(query);
    if (challanMatch) conditions.push({ challanNumber: Number(challanMatch[1]) });
    const orderMatch = /^ord-?(\d{1,9})$/i.exec(query);
    if (orderMatch) conditions.push({ order: { orderNumber: Number(orderMatch[1]) } });
    where.OR = conditions;
  }

  const deliveries = await prisma.delivery.findMany({
    where,
    orderBy: { challanNumber: "desc" },
    take: 100,
    include: {
      order: { select: { orderNumber: true, customer: { select: { name: true } } } },
      driver: { select: { name: true } },
      items: { select: { quantity: true } },
    },
  });

  const href = (nextVoided: boolean) => {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (nextVoided) params.set("voided", "1");
    const text = params.toString();
    return text ? `/challans?${text}` : "/challans";
  };

  return (
    <div className="space-y-4">
      <form action="/challans" className="flex flex-wrap gap-2">
        {showVoided && <input type="hidden" name="voided" value="1" />}
        <Input
          name="q"
          defaultValue={query}
          placeholder="Search challan no., customer, driver or vehicle"
          className="h-11 min-w-0 flex-1 text-base"
        />
        <Button type="submit" className="h-11 bg-blue-600 px-5 hover:bg-blue-700">
          Search
        </Button>
        {query && (
          <Link
            href={href(showVoided)}
            className="inline-flex h-11 items-center px-3 text-sm text-gray-600 underline"
          >
            Clear
          </Link>
        )}
      </form>

      <div className="flex items-center justify-between text-sm text-gray-500">
        <p>
          {deliveries.length} challan{deliveries.length === 1 ? "" : "s"}
          {deliveries.length === 100 ? " (latest 100)" : ""}
        </p>
        <Link href={href(!showVoided)} className="underline">
          {showVoided ? "Hide voided challans" : "Show voided challans"}
        </Link>
      </div>

      {deliveries.length === 0 ? (
        <div className="rounded-xl border bg-white p-8 text-center text-gray-500">
          {query
            ? "No challans found. Try a different search."
            : "No challans yet. One is created every time you record a delivery."}
        </div>
      ) : (
        <div className="space-y-3">
          {deliveries.map((d) => {
            const boxes = d.items.reduce((s, i) => s + i.quantity, 0);
            const isVoided = !!d.voidedAt;
            return (
              <Link
                key={d.id}
                href={`/challans/${d.id}`}
                className="block rounded-xl border bg-white p-4 hover:border-blue-600"
              >
                <div className={isVoided ? "text-gray-400 line-through" : ""}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-blue-700">
                        {formatChallanNumber(d.challanNumber)}
                      </p>
                      <p className="text-lg font-semibold">{d.order.customer.name}</p>
                    </div>
                    <p className="text-lg font-bold">{boxes.toLocaleString("en-US")} boxes</p>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
                    <span>{formatDate(d.deliveryDate)}</span>
                    <span>{formatOrderNumber(d.order.orderNumber)}</span>
                    {d.driver && <span>Driver: {d.driver.name}</span>}
                    {d.vehicleNumber && <span>Vehicle: {d.vehicleNumber}</span>}
                  </div>
                </div>
                {isVoided && <p className="text-sm font-medium text-red-700">VOIDED</p>}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function ChallansPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Challans</h1>
      <Suspense fallback={<p className="text-gray-500">Loading challans...</p>}>
        <ChallanList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
