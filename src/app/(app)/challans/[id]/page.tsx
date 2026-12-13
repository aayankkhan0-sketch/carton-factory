import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { formatChallanNumber } from "@/lib/challans";
import { formatOrderNumber } from "@/lib/orders";
import { formatDate } from "@/lib/dates";
import { PrintButton } from "../../reports/print-button";

async function ChallanDocument({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "orders.view")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to view challans.
      </p>
    );
  }

  const delivery = await prisma.delivery.findFirst({
    where: { id, factoryId: user.factoryId },
    include: {
      order: {
        select: {
          id: true,
          orderNumber: true,
          customer: {
            select: { name: true, companyName: true, address: true, phone: true, whatsapp: true },
          },
        },
      },
      items: {
        include: {
          orderItem: {
            select: { boxType: true, sizeLabel: true, length: true, width: true, height: true },
          },
        },
      },
      driver: { select: { name: true } },
      createdBy: { select: { fullName: true } },
      voidedBy: { select: { fullName: true } },
    },
  });
  if (!delivery) notFound();

  const factory = user.factory;
  const contact = [factory.address, factory.phone].filter(Boolean).join(" · ");
  const customer = delivery.order.customer;
  const voided = !!delivery.voidedAt;
  const canEdit = can(user.role, "orders.deliver") && !voided;

  const items = [...delivery.items].sort((a, b) =>
    a.orderItem.boxType.localeCompare(b.orderItem.boxType)
  );
  const totalBoxes = items.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center gap-3">
        <Link href={`/orders/${delivery.order.id}`} className="text-sm text-gray-600 underline">
          ← Back to {formatOrderNumber(delivery.order.orderNumber)}
        </Link>
        <Link href="/challans" className="text-sm text-gray-600 underline">
          All challans
        </Link>
      </div>

      <div className="no-print flex flex-wrap gap-2">
        <PrintButton />
        {canEdit && (
          <Link
            href={`/challans/${delivery.id}/edit`}
            className="inline-flex h-11 items-center rounded-md border px-5 text-base font-medium hover:bg-gray-100"
          >
            Edit transport details
          </Link>
        )}
      </div>

      <article className="mx-auto max-w-3xl space-y-6 rounded-xl border bg-white p-6 md:p-10 print:max-w-none print:rounded-none print:border-0 print:p-0">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b pb-4">
          <div>
            <p className="text-2xl font-bold">{factory.name}</p>
            {contact && <p className="text-sm text-gray-600">{contact}</p>}
          </div>
          <div className="text-right">
            <p className="text-xl font-bold tracking-wide">DELIVERY CHALLAN</p>
            <p className="text-base">
              No: <span className="font-semibold">{formatChallanNumber(delivery.challanNumber)}</span>
            </p>
            <p className="text-base">
              Date: <span className="font-semibold">{formatDate(delivery.deliveryDate)}</span>
            </p>
          </div>
        </header>

        {voided && (
          <p className="rounded-lg border-2 border-red-600 p-3 text-center text-xl font-bold text-red-700">
            VOIDED
            {delivery.voidReason ? ` — ${delivery.voidReason}` : ""}
          </p>
        )}

        <section className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-sm text-gray-500">Delivered to</p>
            <p className="text-lg font-semibold">{customer.name}</p>
            {customer.companyName && <p>{customer.companyName}</p>}
            {customer.address && <p className="whitespace-pre-line text-sm">{customer.address}</p>}
            {(customer.phone || customer.whatsapp) && (
              <p className="text-sm">{customer.phone ?? customer.whatsapp}</p>
            )}
          </div>
          <div>
            <p className="text-sm text-gray-500">Order</p>
            <p className="text-lg font-semibold">{formatOrderNumber(delivery.order.orderNumber)}</p>
            <p className="mt-2 text-sm text-gray-500">Driver / vehicle</p>
            <p>
              {delivery.driver ? delivery.driver.name : "—"}
              {delivery.vehicleNumber ? ` · ${delivery.vehicleNumber}` : ""}
            </p>
          </div>
        </section>

        <table className="w-full text-left text-base">
          <thead>
            <tr className="border-y bg-gray-50">
              <th className="w-12 px-3 py-2 font-semibold">#</th>
              <th className="px-3 py-2 font-semibold">Description</th>
              <th className="px-3 py-2 text-right font-semibold">Quantity (boxes)</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, index) => (
              <tr key={item.id} className="border-b">
                <td className="px-3 py-3">{index + 1}</td>
                <td className="px-3 py-3">
                  <p className="font-medium">
                    {item.orderItem.boxType}
                    {item.orderItem.sizeLabel ? ` — ${item.orderItem.sizeLabel}` : ""}
                  </p>
                  <p className="text-sm text-gray-600">
                    {item.orderItem.length.toString()} × {item.orderItem.width.toString()}
                    {item.orderItem.height ? ` × ${item.orderItem.height.toString()}` : ""} in
                  </p>
                </td>
                <td className="px-3 py-3 text-right font-semibold">
                  {item.quantity.toLocaleString("en-US")}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-b-2">
              <td className="px-3 py-3" />
              <td className="px-3 py-3 text-right font-bold">Total</td>
              <td className="px-3 py-3 text-right text-lg font-bold">
                {totalBoxes.toLocaleString("en-US")}
              </td>
            </tr>
          </tfoot>
        </table>

        {delivery.notes && (
          <p className="text-sm">
            <span className="font-semibold">Notes:</span> {delivery.notes}
          </p>
        )}

        <footer className="grid grid-cols-3 gap-6 pt-12 text-center text-sm">
          <div>
            <div className="border-t border-gray-800 pt-2">Prepared by</div>
            <p className="text-xs text-gray-500">{delivery.createdBy.fullName}</p>
          </div>
          <div>
            <div className="border-t border-gray-800 pt-2">Driver&apos;s signature</div>
          </div>
          <div>
            <div className="border-t border-gray-800 pt-2">Received by</div>
          </div>
        </footer>
      </article>
    </div>
  );
}

export default function ChallanPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="text-gray-500">Loading challan...</p>}>
      <ChallanDocument params={params} />
    </Suspense>
  );
}
