import { Suspense } from "react";
import Link from "next/link";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { QuoteBadge } from "@/components/quote-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  QUOTATION_STATUSES,
  QUOTATION_LABELS,
  formatQuoteNumber,
  type QuotationStatusValue,
} from "@/lib/quotations";
import { formatOrderNumber } from "@/lib/orders";
import { formatDate } from "@/lib/dates";
import { formatCents, lineTotalCents } from "@/lib/money";

type SearchParams = Promise<{ q?: string; status?: string }>;

const FILTERS = ["open", "confirmed", "discarded", "all"] as const;

async function QuotationList({ searchParams }: { searchParams: SearchParams }) {
  const { q, status } = await searchParams;
  const query = (q ?? "").trim();
  const filter = (FILTERS as readonly string[]).includes(status ?? "") ? (status as string) : "open";

  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "quotations.view")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to view quotations.
      </p>
    );
  }

  const where: Prisma.QuotationWhereInput = { factoryId: user.factoryId };
  if (filter !== "all") where.status = filter.toUpperCase() as QuotationStatusValue;

  if (query) {
    const conditions: Prisma.QuotationWhereInput[] = [
      { customerName: { contains: query, mode: "insensitive" } },
      { customer: { name: { contains: query, mode: "insensitive" } } },
      { customer: { companyName: { contains: query, mode: "insensitive" } } },
    ];
    const numberMatch = /^(?:quo-?)?(\d{1,9})$/i.exec(query);
    if (numberMatch) conditions.push({ quoteNumber: Number(numberMatch[1]) });
    where.OR = conditions;
  }

  const quotations = await prisma.quotation.findMany({
    where,
    orderBy: { quoteNumber: "desc" },
    take: 100,
    include: {
      customer: { select: { name: true, companyName: true } },
      items: { select: { quantity: true, rate: true } },
      confirmedOrder: { select: { id: true, orderNumber: true } },
    },
  });

  const chipHref = (value: string) => {
    const params = new URLSearchParams();
    if (value !== "open") params.set("status", value);
    if (query) params.set("q", query);
    const text = params.toString();
    return text ? `/quotations?${text}` : "/quotations";
  };

  const chips = [
    ...QUOTATION_STATUSES.map((s) => ({ value: s.toLowerCase(), label: QUOTATION_LABELS[s] })),
    { value: "all", label: "All" },
  ];

  return (
    <div className="space-y-4">
      <form action="/quotations" className="flex flex-wrap gap-2">
        {filter !== "open" && <input type="hidden" name="status" value={filter} />}
        <Input
          name="q"
          defaultValue={query}
          placeholder="Search quotation no. or customer"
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
        {quotations.length} quotation{quotations.length === 1 ? "" : "s"}
        {query ? ` matching "${query}"` : ""}
      </p>

      {quotations.length === 0 ? (
        <div className="rounded-xl border bg-white p-8 text-center text-gray-500">
          {query || filter !== "open"
            ? "No quotations found. Try a different search or filter."
            : "No open quotations. Click New Quotation to work out a price."}
        </div>
      ) : (
        <div className="space-y-3">
          {quotations.map((q) => {
            const totalQuantity = q.items.reduce((s, i) => s + i.quantity, 0);
            const totalCents = q.items.reduce((s, i) => s + lineTotalCents(i.quantity, i.rate), 0);
            const who = q.customer?.name ?? q.customerName ?? "—";

            return (
              <Link
                key={q.id}
                href={`/quotations/${q.id}`}
                className="block rounded-xl border bg-white p-4 hover:border-blue-600"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm text-gray-500">{formatQuoteNumber(q.quoteNumber)}</p>
                    <p className="text-lg font-semibold">{who}</p>
                    {q.customer?.companyName && (
                      <p className="text-gray-600">{q.customer.companyName}</p>
                    )}
                    {!q.customer && <p className="text-sm text-gray-500">Not a registered customer</p>}
                  </div>
                  <QuoteBadge status={q.status} />
                </div>
                <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-gray-600">
                  <span>{totalQuantity.toLocaleString("en-US")} boxes</span>
                  <span>{formatDate(q.quoteDate)}</span>
                  <span className="font-semibold text-gray-900">{formatCents(totalCents)}</span>
                  {q.confirmedOrder && (
                    <span>→ {formatOrderNumber(q.confirmedOrder.orderNumber)}</span>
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

export default function QuotationsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Quotations</h1>
        <Link
          href="/quotations/new"
          className="inline-flex h-11 items-center rounded-md bg-blue-600 px-5 text-base font-medium text-white hover:bg-blue-700"
        >
          New Quotation
        </Link>
      </div>

      <Suspense fallback={<p className="text-gray-500">Loading quotations...</p>}>
        <QuotationList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

