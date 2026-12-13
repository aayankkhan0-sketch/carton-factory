import { Suspense } from "react";
import Link from "next/link";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { RollBadge } from "@/components/roll-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatRollNumber, summarizeRoll } from "@/lib/rolls";
import { formatDate } from "@/lib/dates";

type SearchParams = Promise<{ q?: string; status?: string }>;

const FILTERS = [
  { value: "stock", label: "In stock" },
  { value: "used", label: "Used up" },
  { value: "voided", label: "Voided" },
  { value: "all", label: "All" },
] as const;

function kg(value: number): string {
  return value.toLocaleString("en-US", { maximumFractionDigits: 2 }) + " kg";
}

async function RollList({ searchParams }: { searchParams: SearchParams }) {
  const { q, status } = await searchParams;
  const query = (q ?? "").trim();
  const filter = FILTERS.some((f) => f.value === status) ? (status as string) : "stock";

  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "inventory.view")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to view rolls.
      </p>
    );
  }

  const where: Prisma.RollWhereInput = { factoryId: user.factoryId };
  if (query) {
    const conditions: Prisma.RollWhereInput[] = [
      { millName: { contains: query, mode: "insensitive" } },
      { millRollNo: { contains: query, mode: "insensitive" } },
      { quality: { contains: query, mode: "insensitive" } },
      { item: { name: { contains: query, mode: "insensitive" } } },
      { stockIn: { supplierName: { contains: query, mode: "insensitive" } } },
    ];
    const numberMatch = /^(?:rl-?)?(\d{1,9})$/i.exec(query);
    if (numberMatch) conditions.push({ rollNumber: Number(numberMatch[1]) });
    where.OR = conditions;
  }

  const rolls = await prisma.roll.findMany({
    where,
    orderBy: { rollNumber: "desc" },
    take: 300,
    include: {
      item: { select: { name: true } },
      stockIn: {
        select: { quantityChange: true, voidedAt: true, txDate: true, supplierName: true },
      },
      usages: { select: { transaction: { select: { quantityChange: true, voidedAt: true } } } },
    },
  });

  const rows = rolls.map((roll) => ({ roll, summary: summarizeRoll(roll) }));

  const inStock = rows.filter((r) => r.summary.status === "IN_STOCK" || r.summary.status === "PARTLY_USED");
  const remainingTotal = inStock.reduce((sum, r) => sum + r.summary.remainingKg, 0);

  const visible = rows.filter((r) => {
    if (filter === "all") return true;
    if (filter === "stock") return r.summary.status === "IN_STOCK" || r.summary.status === "PARTLY_USED";
    if (filter === "used") return r.summary.status === "USED_UP";
    return r.summary.status === "VOIDED";
  });

  const href = (value: string) => {
    const params = new URLSearchParams();
    if (value !== "stock") params.set("status", value);
    if (query) params.set("q", query);
    const text = params.toString();
    return text ? `/rolls?${text}` : "/rolls";
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border bg-white p-4">
          <p className="text-sm text-gray-500">Rolls in stock</p>
          <p className="mt-1 text-xl font-bold">{inStock.length}</p>
        </div>
        <div className="rounded-xl border bg-white p-4">
          <p className="text-sm text-gray-500">Paper left on those rolls</p>
          <p className="mt-1 text-xl font-bold">{kg(remainingTotal)}</p>
        </div>
      </div>

      <form action="/rolls" className="flex flex-wrap gap-2">
        {filter !== "stock" && <input type="hidden" name="status" value={filter} />}
        <Input
          name="q"
          defaultValue={query}
          placeholder="Search roll no., mill, quality or supplier"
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
        {FILTERS.map((f) => (
          <Link
            key={f.value}
            href={href(f.value)}
            className={`whitespace-nowrap rounded-full border px-4 py-2 text-sm font-medium ${
              filter === f.value
                ? "border-blue-600 bg-blue-600 text-white"
                : "bg-white text-gray-700 hover:bg-gray-100"
            }`}
          >
            {f.label}
          </Link>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="rounded-xl border bg-white p-8 text-center text-gray-500">
          {query || filter !== "stock"
            ? "No rolls found. Try a different search or filter."
            : "No rolls in stock. Click Register Roll when a roll arrives."}
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map(({ roll, summary }) => (
            <Link
              key={roll.id}
              href={`/rolls/${roll.id}`}
              className="block rounded-xl border bg-white p-4 hover:border-blue-600"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm text-gray-500">{formatRollNumber(roll.rollNumber)}</p>
                  <p className="text-lg font-semibold">{roll.item.name}</p>
                  <p className="text-sm text-gray-600">
                    {[roll.quality, `${roll.widthInches.toString()} in wide`, roll.millName]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <RollBadge status={summary.status} />
              </div>
              <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-gray-600">
                <span className="font-semibold text-gray-900">
                  {kg(summary.remainingKg)} left of {kg(summary.totalKg)}
                </span>
                <span>Received {formatDate(roll.stockIn.txDate)}</span>
                {roll.stockIn.supplierName && <span>From {roll.stockIn.supplierName}</span>}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default function RollsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Rolls</h1>
        <Link
          href="/rolls/new"
          className="inline-flex h-11 items-center rounded-md bg-blue-600 px-5 text-base font-medium text-white hover:bg-blue-700"
        >
          Register Roll
        </Link>
      </div>

      <Suspense fallback={<p className="text-gray-500">Loading rolls...</p>}>
        <RollList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
