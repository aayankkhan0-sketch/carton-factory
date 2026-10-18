import { Suspense } from "react";
import Link from "next/link";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PAYMENT_METHODS, METHOD_LABELS, isPaymentMethod } from "@/lib/payments";
import { formatCents, toCents } from "@/lib/money";
import { todayInKarachi, toDateOnly, formatDate } from "@/lib/dates";
import { formatOrderNumber } from "@/lib/orders";
import { voidPayment } from "./actions";
import { VoidPayment } from "./void-payment";

type SearchParams = Promise<{ q?: string; method?: string; voided?: string }>;

async function PaymentList({ searchParams }: { searchParams: SearchParams }) {
  const { q, method, voided } = await searchParams;
  const query = (q ?? "").trim();
  const showVoided = voided === "1";
  const methodFilter = method && isPaymentMethod(method) ? method : "all";

  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "payments.view")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to view payments.
      </p>
    );
  }

  const canVoid = can(user.role, "payments.void");
  const today = todayInKarachi();
  const monthStart = today.slice(0, 8) + "01";

  const where: Prisma.PaymentWhereInput = { factoryId: user.factoryId };
  if (!showVoided) where.voidedAt = null;
  if (methodFilter !== "all") where.method = methodFilter;
  if (query) {
    where.OR = [
      { customer: { name: { contains: query, mode: "insensitive" } } },
      { customer: { companyName: { contains: query, mode: "insensitive" } } },
      { referenceNo: { contains: query, mode: "insensitive" } },
    ];
  }

  const payments = await prisma.payment.findMany({
    where,
    orderBy: [{ paymentDate: "desc" }, { createdAt: "desc" }],
    take: 100,
    include: {
      customer: { select: { id: true, name: true, companyName: true } },
      order: { select: { id: true, orderNumber: true } },
      createdBy: { select: { fullName: true } },
      voidedBy: { select: { fullName: true } },
    },
  });

  const todaySum = await prisma.payment.aggregate({
    where: { factoryId: user.factoryId, voidedAt: null, paymentDate: toDateOnly(today) },
    _sum: { amount: true },
  });
  const monthSum = await prisma.payment.aggregate({
    where: {
      factoryId: user.factoryId,
      voidedAt: null,
      paymentDate: { gte: toDateOnly(monthStart), lte: toDateOnly(today) },
    },
    _sum: { amount: true },
  });
  const todayCents = toCents(todaySum._sum.amount?.toString() ?? "0");
  const monthCents = toCents(monthSum._sum.amount?.toString() ?? "0");

  const href = (nextMethod: string, nextVoided = showVoided) => {
    const params = new URLSearchParams();
    if (nextMethod !== "all") params.set("method", nextMethod);
    if (query) params.set("q", query);
    if (nextVoided) params.set("voided", "1");
    const text = params.toString();
    return text ? `/payments?${text}` : "/payments";
  };

  const chips = [
    { value: "all", label: "All methods" },
    ...PAYMENT_METHODS.map((m) => ({ value: m, label: METHOD_LABELS[m] })),
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border bg-white p-4">
          <p className="text-sm text-gray-500">Received today</p>
          <p className="mt-1 text-xl font-bold">{formatCents(todayCents)}</p>
        </div>
        <div className="rounded-xl border bg-white p-4">
          <p className="text-sm text-gray-500">Received this month</p>
          <p className="mt-1 text-xl font-bold">{formatCents(monthCents)}</p>
        </div>
      </div>

      <form action="/payments" className="flex flex-wrap gap-2">
        {methodFilter !== "all" && <input type="hidden" name="method" value={methodFilter} />}
        {showVoided && <input type="hidden" name="voided" value="1" />}
        <Input
          name="q"
          defaultValue={query}
          placeholder="Search customer or reference no."
          className="h-11 min-w-0 flex-1 text-base"
        />
        <Button type="submit" className="h-11 bg-blue-600 px-5 hover:bg-blue-700">
          Search
        </Button>
        {query && (
          <Link
            href={href(methodFilter)}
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
              methodFilter === chip.value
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
          {payments.length} payment{payments.length === 1 ? "" : "s"}
          {payments.length === 100 ? " (latest 100)" : ""}
        </p>
        <Link href={href(methodFilter, !showVoided)} className="underline">
          {showVoided ? "Hide voided payments" : "Show voided payments"}
        </Link>
      </div>

      {payments.length === 0 ? (
        <div className="rounded-xl border bg-white p-8 text-center text-gray-500">
          {query || methodFilter !== "all"
            ? "No payments found. Try a different search or filter."
            : "No payments yet. Click Record Payment to add the first one."}
        </div>
      ) : (
        <div className="space-y-3">
          {payments.map((p) => {
            const isVoided = !!p.voidedAt;
            return (
              <div key={p.id} className="rounded-xl border bg-white p-4">
                <div className={isVoided ? "text-gray-400 line-through" : ""}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <Link
                        href={`/customers/${p.customer.id}`}
                        className="text-lg font-semibold underline"
                      >
                        {p.customer.name}
                      </Link>
                      {p.customer.companyName && (
                        <p className="text-sm">{p.customer.companyName}</p>
                      )}
                    </div>
                    <p className="text-xl font-bold">{formatCents(toCents(p.amount.toString()))}</p>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
                    <span>{formatDate(p.paymentDate)}</span>
                    <span>{METHOD_LABELS[p.method]}</span>
                    {p.referenceNo && <span>Ref: {p.referenceNo}</span>}
                    <span>
                      {p.order ? (
                        <Link href={`/orders/${p.order.id}`} className="underline">
                          {formatOrderNumber(p.order.orderNumber)}
                        </Link>
                      ) : (
                        "Advance / on account"
                      )}
                    </span>
                  </div>
                  {p.notes && <p className="mt-1 text-sm">Notes: {p.notes}</p>}
                </div>
                <p className="mt-1 text-sm text-gray-500">Recorded by {p.createdBy.fullName}</p>
                {isVoided ? (
                  <p className="text-sm font-medium text-red-700">
                    Voided by {p.voidedBy?.fullName ?? "Owner"}
                    {p.voidReason ? `: ${p.voidReason}` : ""}
                  </p>
                ) : (
                  canVoid && <VoidPayment action={voidPayment.bind(null, p.id)} />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function PaymentsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Payments</h1>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/payments/outstanding"
            className="inline-flex h-11 items-center rounded-md border px-5 text-base font-medium hover:bg-gray-100"
          >
            Outstanding Balances
          </Link>
          <Link
            href="/payments/new"
            className="inline-flex h-11 items-center rounded-md bg-blue-600 px-5 text-base font-medium text-white hover:bg-blue-700"
          >
            Record Payment
          </Link>
        </div>
      </div>

      <Suspense fallback={<p className="text-gray-500">Loading payments...</p>}>
        <PaymentList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

