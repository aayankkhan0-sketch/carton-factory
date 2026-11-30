import { Suspense } from "react";
import Link from "next/link";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatCents } from "@/lib/money";
import { getSupplierBalances } from "@/lib/suppliers";
import { SUPPLIER_TYPES, SUPPLIER_TYPE_LABELS, isSupplierType } from "@/lib/supplier-types";

type SearchParams = Promise<{ q?: string; type?: string; archived?: string }>;

async function SupplierList({ searchParams }: { searchParams: SearchParams }) {
  const { q, type, archived } = await searchParams;
  const query = (q ?? "").trim();
  const showArchived = archived === "1";
  const typeValue = type && isSupplierType(type) ? type : null;

  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "suppliers.view")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to view suppliers.
      </p>
    );
  }

  const where: Prisma.SupplierWhereInput = {
    factoryId: user.factoryId,
    archivedAt: showArchived ? { not: null } : null,
  };
  if (typeValue) where.type = typeValue;
  if (query) {
    where.OR = [
      { name: { contains: query, mode: "insensitive" } },
      { phone: { contains: query } },
      { whatsapp: { contains: query } },
    ];
  }

  const suppliers = await prisma.supplier.findMany({
    where,
    orderBy: { name: "asc" },
    take: 300,
  });

  const balances = await getSupplierBalances(user.factoryId);
  let totalOwed = 0;
  let owedCount = 0;
  for (const balance of balances.values()) {
    if (balance.owedCents > 0) {
      totalOwed += balance.owedCents;
      owedCount += 1;
    }
  }

  const href = (nextType: string, nextArchived = showArchived) => {
    const params = new URLSearchParams();
    if (nextType !== "all") params.set("type", nextType);
    if (query) params.set("q", query);
    if (nextArchived) params.set("archived", "1");
    const text = params.toString();
    return text ? `/suppliers?${text}` : "/suppliers";
  };

  const chips = [
    { value: "all", label: "All" },
    ...SUPPLIER_TYPES.map((t) => ({ value: t, label: SUPPLIER_TYPE_LABELS[t] })),
  ];
  const activeChip = typeValue ?? "all";

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-red-200 bg-red-50 p-4">
        <p className="text-sm text-red-800">Total you owe suppliers</p>
        <p className="text-3xl font-bold text-red-800">{formatCents(totalOwed)}</p>
        <p className="text-sm text-red-800">
          to {owedCount} supplier{owedCount === 1 ? "" : "s"}
        </p>
      </div>

      <form action="/suppliers" className="flex flex-wrap gap-2">
        {typeValue && <input type="hidden" name="type" value={typeValue} />}
        {showArchived && <input type="hidden" name="archived" value="1" />}
        <Input
          name="q"
          defaultValue={query}
          placeholder="Search name or phone"
          className="h-11 min-w-0 flex-1 text-base"
        />
        <Button type="submit" className="h-11 bg-blue-600 px-5 hover:bg-blue-700">
          Search
        </Button>
        {query && (
          <Link
            href={href(activeChip)}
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
              activeChip === chip.value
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
          {suppliers.length} {showArchived ? "archived " : ""}supplier
          {suppliers.length === 1 ? "" : "s"}
        </p>
        <Link href={href(activeChip, !showArchived)} className="underline">
          {showArchived ? "Show active suppliers" : "Show archived suppliers"}
        </Link>
      </div>

      {suppliers.length === 0 ? (
        <div className="rounded-xl border bg-white p-8 text-center text-gray-500">
          {query || typeValue
            ? "No suppliers found. Try a different search or filter."
            : showArchived
            ? "No archived suppliers."
            : "No suppliers yet. Click Add Supplier to create your first one."}
        </div>
      ) : (
        <div className="space-y-3">
          {suppliers.map((s) => {
            const owed = balances.get(s.id)?.owedCents ?? 0;
            return (
              <Link
                key={s.id}
                href={`/suppliers/${s.id}`}
                className="block rounded-xl border bg-white p-4 hover:border-blue-600"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-lg font-semibold">{s.name}</p>
                    <p className="text-sm text-gray-500">{SUPPLIER_TYPE_LABELS[s.type]}</p>
                    {s.phone && <p className="text-sm text-gray-600">{s.phone}</p>}
                  </div>
                  <div className="text-right">
                    {owed > 0 ? (
                      <>
                        <p className="text-sm text-gray-500">You owe</p>
                        <p className="text-xl font-bold text-red-700">{formatCents(owed)}</p>
                      </>
                    ) : owed < 0 ? (
                      <>
                        <p className="text-sm text-gray-500">Advance paid</p>
                        <p className="text-xl font-bold text-green-700">{formatCents(-owed)}</p>
                      </>
                    ) : (
                      <p className="text-sm font-medium text-gray-500">Settled</p>
                    )}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function SuppliersPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Suppliers</h1>
        <Link
          href="/suppliers/new"
          className="inline-flex h-11 items-center rounded-md bg-blue-600 px-5 text-base font-medium text-white hover:bg-blue-700"
        >
          Add Supplier
        </Link>
      </div>

      <Suspense fallback={<p className="text-gray-500">Loading suppliers...</p>}>
        <SupplierList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
