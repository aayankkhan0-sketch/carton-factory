import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { todayInKarachi } from "@/lib/dates";
import { formatCents, lineTotalCents, toCents } from "@/lib/money";
import { formatQuoteNumber } from "@/lib/quotations";
import { confirmQuotation } from "../../actions";
import { ConfirmForm } from "./confirm-form";

async function ConfirmContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "quotations.confirm") || !can(user.role, "orders.create")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to confirm quotations.
      </p>
    );
  }

  const quote = await prisma.quotation.findFirst({
    where: { id, factoryId: user.factoryId },
    include: {
      items: { select: { quantity: true, rate: true } },
      manufacturer: { select: { name: true } },
    },
  });
  if (!quote) notFound();

  const backHref = `/quotations/${quote.id}`;

  if (quote.status !== "OPEN") {
    return (
      <div className="space-y-3">
        <p className="rounded-lg bg-yellow-50 p-4 text-yellow-800">
          This quotation is no longer open, so it cannot be confirmed.
        </p>
        <Link href={backHref} className="text-gray-600 underline">
          ← Back to the quotation
        </Link>
      </div>
    );
  }

  const customers = await prisma.customer.findMany({
    where: { factoryId: user.factoryId, archivedAt: null },
    orderBy: { name: "asc" },
    select: { id: true, name: true, companyName: true },
    take: 500,
  });

  const defaultCustomerId = customers.some((c) => c.id === quote.customerId)
    ? (quote.customerId ?? "")
    : "";
  const totalCents = quote.items.reduce((s, i) => s + lineTotalCents(i.quantity, i.rate), 0);
  const totalBoxes = quote.items.reduce((s, i) => s + i.quantity, 0);

  return (
    <div className="space-y-4">
      <p className="rounded-xl bg-gray-100 p-4 text-base">
        <span className="font-semibold">{formatQuoteNumber(quote.quoteNumber)}</span> ·{" "}
        {totalBoxes.toLocaleString("en-US")} boxes · Quoted total{" "}
        <span className="font-bold">{formatCents(totalCents)}</span>
        <br />
        The boxes, rates and costing are copied into the new order.
        {quote.manufacturer && quote.manufacturerRate && (
          <>
            <br />
            The order will be made by{" "}
            <span className="font-semibold">{quote.manufacturer.name}</span> at{" "}
            {formatCents(toCents(quote.manufacturerRate.toString()))} per box. It shows &quot;With{" "}
            {quote.manufacturer.name}&quot; until you mark it received.
          </>
        )}
      </p>
      <div className="rounded-xl border bg-white p-4 md:p-6">
        <ConfirmForm
          action={confirmQuotation.bind(null, quote.id)}
          customers={customers}
          defaultCustomerId={defaultCustomerId}
          typedName={quote.customerId ? null : quote.customerName}
          defaultOrderDate={todayInKarachi()}
          defaultNotes={quote.notes ?? ""}
          backHref={backHref}
        />
      </div>
    </div>
  );
}

export default function ConfirmQuotationPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <div className="max-w-3xl space-y-6">
      <Link href="/quotations" className="text-sm text-gray-600 underline">
        ← Back to Quotations
      </Link>
      <h1 className="text-2xl font-bold">Confirm Quotation</h1>
      <Suspense fallback={<p className="text-gray-500">Loading...</p>}>
        <ConfirmContent params={params} />
      </Suspense>
    </div>
  );
}
