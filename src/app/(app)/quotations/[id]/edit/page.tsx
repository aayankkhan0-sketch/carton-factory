import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { dateKey, todayInKarachi } from "@/lib/dates";
import { formatQuoteNumber } from "@/lib/quotations";
import { getMaterialOptions } from "@/lib/material-options";
import { QuotationForm } from "../../quotation-form";
import { updateQuotation } from "../../actions";

async function EditContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "quotations.edit")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to edit quotations.
      </p>
    );
  }

  const quote = await prisma.quotation.findFirst({
    where: { id, factoryId: user.factoryId },
    include: {
      items: { orderBy: [{ boxType: "asc" }, { sizeLabel: "asc" }] },
      costLines: { orderBy: { position: "asc" } },
    },
  });
  if (!quote) notFound();

  const backHref = `/quotations/${quote.id}`;

  if (quote.status !== "OPEN") {
    return (
      <div className="space-y-3">
        <p className="rounded-lg bg-yellow-50 p-4 text-yellow-800">
          This quotation is no longer open, so it cannot be edited.
        </p>
        <Link href={backHref} className="text-gray-600 underline">
          ← Back to the quotation
        </Link>
      </div>
    );
  }

  const customers = await prisma.customer.findMany({
    where: {
      factoryId: user.factoryId,
      OR: [{ archivedAt: null }, ...(quote.customerId ? [{ id: quote.customerId }] : [])],
    },
    orderBy: { name: "asc" },
    select: { id: true, name: true, companyName: true },
    take: 500,
  });
  const manufacturers = await prisma.supplier.findMany({
    where: {
      factoryId: user.factoryId,
      type: "MANUFACTURER",
      OR: [{ archivedAt: null }, ...(quote.manufacturerId ? [{ id: quote.manufacturerId }] : [])],
    },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
    take: 300,
  });
  const materials = await getMaterialOptions(user.factoryId, can(user.role, "inventory.viewCosts"));

  return (
    <div className="rounded-xl border bg-white p-4 md:p-6">
      <QuotationForm
        action={updateQuotation.bind(null, quote.id)}
        customers={customers}
        manufacturers={manufacturers}
        materials={materials}
        defaultDate={todayInKarachi()}
        submitLabel="Save Changes"
        cancelHref={backHref}
        initial={{
          customerId: quote.customerId ?? "",
          customerName: quote.customerName ?? "",
          quoteDate: dateKey(quote.quoteDate),
          notes: quote.notes ?? "",
          manufacturerId: quote.manufacturerId ?? "",
          manufacturerRate: quote.manufacturerRate ? quote.manufacturerRate.toString() : "",
          lines: quote.items.map((i) => ({
            boxType: i.boxType,
            sizeLabel: i.sizeLabel ?? "",
            length: i.length.toString(),
            width: i.width.toString(),
            height: i.height ? i.height.toString() : "",
            quantity: String(i.quantity),
            rate: i.rate.toString(),
          })),
          materialLines: quote.costLines
            .filter((l) => l.kind === "MATERIAL")
            .map((l) => ({
              inventoryItemId: l.inventoryItemId ?? "",
              name: l.name,
              quantity: l.quantity.toString(),
              unit: l.unit ?? "",
              unitCost: l.unitCost.toString(),
            })),
          otherLines: quote.costLines
            .filter((l) => l.kind === "OTHER")
            .map((l) => ({ name: l.name, amount: l.unitCost.toString() })),
        }}
      />
    </div>
  );
}

async function Heading({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return <h1 className="text-2xl font-bold">Edit Quotation</h1>;
  const user = await getCurrentUser();
  if (!user) return null;
  const quote = await prisma.quotation.findFirst({
    where: { id, factoryId: user.factoryId },
    select: { quoteNumber: true },
  });
  return (
    <h1 className="text-2xl font-bold">
      Edit {quote ? formatQuoteNumber(quote.quoteNumber) : "Quotation"}
    </h1>
  );
}

export default function EditQuotationPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <div className="max-w-3xl space-y-6">
      <Link href="/quotations" className="text-sm text-gray-600 underline">
        ← Back to Quotations
      </Link>
      <Suspense fallback={<h1 className="text-2xl font-bold">Edit Quotation</h1>}>
        <Heading params={params} />
      </Suspense>
      <Suspense fallback={<p className="text-gray-500">Loading...</p>}>
        <EditContent params={params} />
      </Suspense>
    </div>
  );
}
