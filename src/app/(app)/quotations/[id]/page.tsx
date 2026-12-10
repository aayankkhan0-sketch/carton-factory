import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { QuoteBadge } from "@/components/quote-badge";
import { CostingSummary } from "@/components/costing-summary";
import { formatQuoteNumber } from "@/lib/quotations";
import { formatOrderNumber } from "@/lib/orders";
import { outsourcedCostCents } from "@/lib/costing";
import { formatDate } from "@/lib/dates";
import { formatCents, lineTotalCents, toCents } from "@/lib/money";
import { discardQuotation } from "../actions";
import { DiscardQuotation } from "./discard-quotation";

async function QuotationDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "quotations.view")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to view quotations.
      </p>
    );
  }

  const quote = await prisma.quotation.findFirst({
    where: { id, factoryId: user.factoryId },
    include: {
      customer: { select: { id: true, name: true, companyName: true } },
      createdBy: { select: { fullName: true } },
      confirmedOrder: { select: { id: true, orderNumber: true } },
      manufacturer: { select: { id: true, name: true } },
      items: { orderBy: [{ boxType: "asc" }, { sizeLabel: "asc" }] },
      costLines: { orderBy: { position: "asc" } },
    },
  });
  if (!quote) notFound();

  const isOpen = quote.status === "OPEN";
  const totalQuantity = quote.items.reduce((s, i) => s + i.quantity, 0);
  const totalCents = quote.items.reduce((s, i) => s + lineTotalCents(i.quantity, i.rate), 0);

  const manufacturerRateCents = quote.manufacturerRate ? toCents(quote.manufacturerRate.toString()) : 0;
  const outsourcedCents = quote.manufacturer
    ? outsourcedCostCents(totalQuantity, quote.manufacturerRate)
    : 0;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/quotations" className="text-sm text-gray-600 underline">
          ← Back to Quotations
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold">{formatQuoteNumber(quote.quoteNumber)}</h1>
          <QuoteBadge status={quote.status} />
        </div>
        <p className="mt-1 text-lg">
          {quote.customer ? (
            <>
              <Link
                href={`/customers/${quote.customer.id}`}
                className="font-semibold text-blue-700 underline"
              >
                {quote.customer.name}
              </Link>
              {quote.customer.companyName && (
                <span className="text-gray-600"> · {quote.customer.companyName}</span>
              )}
            </>
          ) : (
            <>
              <span className="font-semibold">{quote.customerName}</span>
              <span className="text-gray-500"> (not a registered customer)</span>
            </>
          )}
        </p>
      </div>

      {isOpen && (
        <div className="flex flex-wrap items-start gap-3">
          {can(user.role, "quotations.confirm") && (
            <Link
              href={`/quotations/${quote.id}/confirm`}
              className="inline-flex h-12 items-center rounded-md bg-green-700 px-6 text-base font-medium text-white hover:bg-green-800"
            >
              Confirm → Create Order
            </Link>
          )}
          {can(user.role, "quotations.edit") && (
            <Link
              href={`/quotations/${quote.id}/edit`}
              className="inline-flex h-12 items-center rounded-md border px-6 text-base font-medium hover:bg-gray-100"
            >
              Edit
            </Link>
          )}
          {can(user.role, "quotations.discard") && (
            <DiscardQuotation action={discardQuotation.bind(null, quote.id)} />
          )}
        </div>
      )}

      {quote.status === "CONFIRMED" && quote.confirmedOrder && (
        <p className="rounded-lg bg-green-50 p-4 text-green-800">
          This quotation was confirmed and became{" "}
          <Link href={`/orders/${quote.confirmedOrder.id}`} className="font-semibold underline">
            {formatOrderNumber(quote.confirmedOrder.orderNumber)}
          </Link>
          .
        </p>
      )}

      {quote.status === "DISCARDED" && (
        <p className="rounded-lg bg-gray-100 p-4 text-gray-700">
          Discarded{quote.discardedAt ? ` on ${formatDate(quote.discardedAt)}` : ""}
          {quote.discardReason ? `: ${quote.discardReason}` : ""}
        </p>
      )}

      <section className="rounded-xl border bg-white p-4">
        <h2 className="mb-3 text-lg font-bold">Details</h2>
        <dl className="grid gap-3 sm:grid-cols-3">
          <div>
            <dt className="text-sm text-gray-500">Date</dt>
            <dd>{formatDate(quote.quoteDate)}</dd>
          </div>
          <div>
            <dt className="text-sm text-gray-500">Total boxes</dt>
            <dd>{totalQuantity.toLocaleString("en-US")}</dd>
          </div>
          <div>
            <dt className="text-sm text-gray-500">Prepared by</dt>
            <dd>{quote.createdBy.fullName}</dd>
          </div>
        </dl>
        <div className="mt-3">
          <p className="text-sm text-gray-500">Made by</p>
          {quote.manufacturer ? (
            <p>
              <Link href={`/suppliers/${quote.manufacturer.id}`} className="font-semibold underline">
                {quote.manufacturer.name}
              </Link>{" "}
              · {formatCents(manufacturerRateCents)} per box (
              {formatCents(outsourcedCents)} for {totalQuantity.toLocaleString("en-US")} boxes)
            </p>
          ) : (
            <p>Our factory</p>
          )}
        </div>
        <div className="mt-3">
          <p className="text-sm text-gray-500">Notes</p>
          <p className="whitespace-pre-line">{quote.notes ?? "—"}</p>
        </div>
      </section>

      <section className="rounded-xl border bg-white p-4">
        <h2 className="mb-3 text-lg font-bold">Boxes</h2>
        <div className="space-y-3">
          {quote.items.map((item) => (
            <div key={item.id} className="border-b pb-3 last:border-0 last:pb-0">
              <p className="font-semibold">
                {item.boxType}
                {item.sizeLabel ? ` — ${item.sizeLabel}` : ""}
              </p>
              <p className="text-sm text-gray-600">
                {item.length.toString()} × {item.width.toString()}
                {item.height ? ` × ${item.height.toString()}` : ""} in
              </p>
              <p className="text-base">
                {item.quantity.toLocaleString("en-US")} boxes × {formatCents(toCents(item.rate))} ={" "}
                <span className="font-bold">
                  {formatCents(lineTotalCents(item.quantity, item.rate))}
                </span>
              </p>
            </div>
          ))}
        </div>
        <p className="mt-4 rounded-lg bg-gray-100 p-3 text-xl">
          Quoted total: <span className="font-bold">{formatCents(totalCents)}</span>
        </p>
      </section>

      <section className="rounded-xl border bg-white p-4">
        <h2 className="mb-3 text-lg font-bold">Costing</h2>
        <CostingSummary
          lines={quote.costLines.map((l) => ({
            id: l.id,
            kind: l.kind,
            name: l.name,
            quantity: l.quantity.toString(),
            unit: l.unit,
            unitCost: l.unitCost.toString(),
          }))}
          sellingCents={totalCents}
          totalBoxes={totalQuantity}
          extra={
            quote.manufacturer && outsourcedCents > 0
              ? {
                  label: `${quote.manufacturer.name} (${totalQuantity.toLocaleString(
                    "en-US"
                  )} boxes × ${formatCents(manufacturerRateCents)})`,
                  cents: outsourcedCents,
                }
              : null
          }
        />
      </section>
    </div>
  );
}

export default function QuotationDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-gray-500">Loading quotation...</p>}>
      <QuotationDetail params={params} />
    </Suspense>
  );
}
