import { Suspense } from "react";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { StockBadge } from "@/components/stock-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { INVENTORY_CATEGORIES, stockStatus, formatQty } from "@/lib/inventory";

type SearchParams = Promise<{ q?: string; category?: string; archived?: string }>;

async function InventoryList({ searchParams }: { searchParams: SearchParams }) {
  const { q, category, archived } = await searchParams;
  const query = (q ?? "").trim();
  const showArchived = archived === "1";

  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "inventory.view")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to view inventory.
      </p>
    );
  }

  const items = await prisma.inventoryItem.findMany({
    where: {
      factoryId: user.factoryId,
      archivedAt: showArchived ? { not: null } : null,
    },
    orderBy: { name: "asc" },
    take: 500,
  });

  const sums = await prisma.inventoryTransaction.groupBy({
    by: ["itemId"],
    where: {
      factoryId: user.factoryId,
      voidedAt: null,
      itemId: { in: items.map((i) => i.id) },
    },
    _sum: { quantityChange: true },
  });
  const stockById = new Map(
    sums.map((s) => [s.itemId, Number(s._sum.quantityChange?.toString() ?? "0")])
  );

  const rows = items.map((item) => {
    const current = stockById.get(item.id) ?? 0;
    const minimum = Number(item.minStock.toString());
    return { item, current, minimum, status: stockStatus(current, minimum) };
  });

  const attention = rows.filter((r) => r.status !== "OK");
  const categoryParam = category ?? "";
  const filter =
    categoryParam === "low"
      ? "low"
      : (INVENTORY_CATEGORIES as readonly string[]).includes(categoryParam)
      ? categoryParam
      : "all";

  const visible = rows.filter((r) => {
    const matchesFilter =
      filter === "all" ||
      (filter === "low" ? r.status !== "OK" : r.item.category === filter);
    const matchesQuery = !query || r.item.name.toLowerCase().includes(query.toLowerCase());
    return matchesFilter && matchesQuery;
  });

  const href = (nextCategory: string, nextArchived = showArchived) => {
    const params = new URLSearchParams();
    if (nextCategory !== "all") params.set("category", nextCategory);
    if (query) params.set("q", query);
    if (nextArchived) params.set("archived", "1");
    const text = params.toString();
    return text ? `/inventory?${text}` : "/inventory";
  };

  const chips = [
    { value: "all", label: "All" },
    { value: "low", label: `Low stock (${attention.length})` },
    ...INVENTORY_CATEGORIES.map((c) => ({ value: c, label: c })),
  ];

  return (
    <div className="space-y-4">
      {!showArchived && attention.length > 0 && (
        <Link
          href="/inventory?category=low"
          className="block rounded-xl border border-red-200 bg-red-50 p-4 font-semibold text-red-800"
        >
          {attention.length} item{attention.length === 1 ? " is" : "s are"} low or out of stock.
          Tap to see {attention.length === 1 ? "it" : "them"}.
        </Link>
      )}

      <form action="/inventory" className="flex flex-wrap gap-2">
        {filter !== "all" && <input type="hidden" name="category" value={filter} />}
        {showArchived && <input type="hidden" name="archived" value="1" />}
        <Input
          name="q"
          defaultValue={query}
          placeholder="Search by item name"
          className="h-11 min-w-0 flex-1 text-base"
        />
        <Button type="submit" className="h-11 bg-blue-600 px-5 hover:bg-blue-700">
          Search
        </Button>
        {query && (
          <Link
            href={href(filter)}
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
            href={href(chip.value)}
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

      <div className="flex items-center justify-between text-sm text-gray-500">
        <p>
          {visible.length} {showArchived ? "archived " : ""}item{visible.length === 1 ? "" : "s"}
        </p>
        <Link href={href(filter, !showArchived)} className="underline">
          {showArchived ? "Show active items" : "Show archived items"}
        </Link>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-xl border bg-white p-8 text-center text-gray-500">
          {query || filter !== "all"
            ? "No items found. Try a different search or filter."
            : showArchived
            ? "No archived items."
            : "No items yet. Click Add Item to create your first one."}
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map(({ item, current, minimum, status }) => (
            <Link
              key={item.id}
              href={`/inventory/${item.id}`}
              className="block rounded-xl border bg-white p-4 hover:border-blue-600"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-lg font-semibold">{item.name}</p>
                  <p className="text-sm text-gray-500">{item.category}</p>
                </div>
                <StockBadge status={status} />
              </div>
              <div className="mt-3 flex flex-wrap items-baseline gap-x-6 gap-y-1">
                <p className={`text-2xl font-bold ${current < 0 ? "text-red-700" : ""}`}>
                  {formatQty(current, item.unit)}
                </p>
                {minimum > 0 && (
                  <p className="text-sm text-gray-600">Minimum: {formatQty(minimum, item.unit)}</p>
                )}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default function InventoryPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Inventory</h1>
        <Link
          href="/inventory/new"
          className="inline-flex h-11 items-center rounded-md bg-blue-600 px-5 text-base font-medium text-white hover:bg-blue-700"
        >
          Add Item
        </Link>
      </div>

      <Suspense fallback={<p className="text-gray-500">Loading inventory...</p>}>
        <InventoryList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
