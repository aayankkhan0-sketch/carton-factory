import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { formatCents } from "@/lib/money";
import { formatDate, toDateOnly } from "@/lib/dates";
import { getSupplierBalances, getSupplierStatement } from "@/lib/suppliers";
import { SUPPLIER_TYPE_LABELS } from "@/lib/supplier-types";
import {
  archiveSupplier,
  restoreSupplier,
  voidSupplierPayment,
  voidSupplierBill,
} from "../actions";
import { ArchiveSupplierButton, VoidEntry } from "../supplier-forms";

type SearchParams = Promise<{ voided?: string }>;

function balanceText(cents: number): string {
  if (cents > 0) return `You owe ${formatCents(cents)}`;
  if (cents < 0) return `Advance paid ${formatCents(-cents)}`;
  return "Settled";
}

async function SupplierDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: SearchParams;
}) {
  const { id } = await params;
  const { voided } = await searchParams;
  const showVoided = voided === "1";
  if (!z.uuid().safeParse(id).success) notFound();

  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "suppliers.view")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to view suppliers.
      </p>
    );
  }

  const supplier = await prisma.supplier.findFirst({
    where: { id, factoryId: user.factoryId },
  });
  if (!supplier) notFound();

  const balances = await getSupplierBalances(user.factoryId, supplier.id);
  const balance = balances.get(supplier.id) ?? {
    supplierId: supplier.id,
    billsCents: 0,
    paidCents: 0,
    owedCents: 0,
  };
  const { entries, truncated } = await getSupplierStatement(user.factoryId, supplier.id, showVoided);

  const canPay = can(user.role, "suppliers.pay");
  const canBill = can(user.role, "suppliers.bill");
  const canEdit = can(user.role, "suppliers.edit");
  const canArchive = can(user.role, "suppliers.archive");
  const canVoid = can(user.role, "suppliers.void");

  const owes = balance.owedCents > 0;
  const advance = balance.owedCents < 0;

  const button = "inline-flex h-11 items-center rounded-md px-5 text-base font-medium";

  return (
    <div className="space-y-6">
      <div>
        <Link href="/suppliers" className="text-sm text-gray-600 underline">
          ← Back to Suppliers
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold">{supplier.name}</h1>
          {supplier.archivedAt && (
            <span className="rounded-full bg-gray-200 px-3 py-1 text-sm font-medium text-gray-700">
              Archived
            </span>
          )}
        </div>
        <p className="text-gray-600">{SUPPLIER_TYPE_LABELS[supplier.type]}</p>
        <div className="mt-1 flex flex-wrap gap-x-5 text-sm text-gray-600">
          {supplier.phone && (
            <a href={`tel:${supplier.phone}`} className="text-blue-700 underline">
              {supplier.phone}
            </a>
          )}
          {supplier.whatsapp && <span>WhatsApp: {supplier.whatsapp}</span>}
        </div>
        {supplier.address && <p className="mt-1 whitespace-pre-line text-sm text-gray-600">{supplier.address}</p>}
        {supplier.notes && (
          <p className="mt-1 whitespace-pre-line text-sm text-gray-500">Notes: {supplier.notes}</p>
        )}
      </div>

      <div className="flex flex-wrap gap-3">
        {canPay && (
          <Link
            href={`/suppliers/${supplier.id}/pay`}
            className={`${button} bg-blue-600 text-white hover:bg-blue-700`}
          >
            Record Payment
          </Link>
        )}
        {canBill && (
          <Link href={`/suppliers/${supplier.id}/bill`} className={`${button} border hover:bg-gray-100`}>
            Add Bill
          </Link>
        )}
        {canEdit && (
          <Link href={`/suppliers/${supplier.id}/edit`} className={`${button} border hover:bg-gray-100`}>
            Edit
          </Link>
        )}
        {canArchive && !supplier.archivedAt && (
          <ArchiveSupplierButton action={archiveSupplier.bind(null, supplier.id)} />
        )}
        {canArchive && supplier.archivedAt && (
          <form action={restoreSupplier.bind(null, supplier.id)}>
            <button type="submit" className={`${button} bg-blue-600 text-white hover:bg-blue-700`}>
              Restore Supplier
            </button>
          </form>
        )}
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-xl border bg-white p-4">
          <p className="text-sm text-gray-500">Total bills</p>
          <p className="mt-1 text-lg font-bold md:text-xl">{formatCents(balance.billsCents)}</p>
        </div>
        <div className="rounded-xl border bg-white p-4">
          <p className="text-sm text-gray-500">Total paid</p>
          <p className="mt-1 text-lg font-bold md:text-xl">{formatCents(balance.paidCents)}</p>
        </div>
        <div className="rounded-xl border bg-white p-4">
          <p className="text-sm text-gray-500">{advance ? "Advance paid" : "You owe"}</p>
          <p
            className={`mt-1 text-lg font-bold md:text-xl ${
              owes ? "text-red-700" : advance ? "text-green-700" : ""
            }`}
          >
            {formatCents(Math.abs(balance.owedCents))}
          </p>
        </div>
      </div>

      <section className="rounded-xl border bg-white p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold">Khata</h2>
          <Link
            href={showVoided ? `/suppliers/${supplier.id}` : `/suppliers/${supplier.id}?voided=1`}
            className="text-sm text-gray-600 underline"
          >
            {showVoided ? "Hide voided entries" : "Show voided entries"}
          </Link>
        </div>

        {truncated && (
          <p className="mb-3 rounded-lg bg-yellow-50 p-3 text-sm text-yellow-800">
            This khata has a very long history, so only the latest entries are listed and running
            balances are hidden. The totals above are complete.
          </p>
        )}

        {entries.length === 0 ? (
          <p className="text-gray-500">
            No bills or payments yet. Bills appear here when you add one, or when a Stock In is
            linked to this supplier.
          </p>
        ) : (
          <div className="space-y-4">
            {entries.map((e) => (
              <div key={e.key} className="border-b pb-4 last:border-0 last:pb-0">
                <div className={e.voided ? "text-gray-400 line-through" : ""}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold">{e.title}</p>
                      <p className="text-sm">
                        {formatDate(toDateOnly(e.date))} · {e.detail}
                      </p>
                    </div>
                    <div className="text-right">
                      {e.billCents > 0 && (
                        <p className={`font-bold ${e.voided ? "" : "text-red-700"}`}>
                          + {formatCents(e.billCents)}
                        </p>
                      )}
                      {e.paymentCents > 0 && (
                        <p className={`font-bold ${e.voided ? "" : "text-green-700"}`}>
                          − {formatCents(e.paymentCents)}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {e.balanceAfterCents !== null && !e.voided && (
                  <p className="text-sm text-gray-600">Balance after: {balanceText(e.balanceAfterCents)}</p>
                )}
                <p className="text-sm text-gray-500">
                  {e.kind === "purchase" ? "Recorded in Inventory" : "Recorded"} by {e.recordedBy}
                </p>

                {e.voided ? (
                  <p className="text-sm font-medium text-red-700">
                    Voided by {e.voidedBy ?? "Owner"}
                    {e.voidReason ? `: ${e.voidReason}` : ""}
                  </p>
                ) : e.kind === "payment" ? (
                  canVoid && (
                    <VoidEntry action={voidSupplierPayment.bind(null, e.id)} label="Void this payment" />
                  )
                ) : e.kind === "bill" ? (
                  canVoid && <VoidEntry action={voidSupplierBill.bind(null, e.id)} label="Void this bill" />
                ) : (
                  e.itemId && (
                    <p className="text-sm">
                      <Link href={`/inventory/${e.itemId}`} className="underline">
                        View item
                      </Link>{" "}
                      <span className="text-gray-500">(a mistake is voided there)</span>
                    </p>
                  )
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default function SupplierDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: SearchParams;
}) {
  return (
    <Suspense fallback={<p className="text-gray-500">Loading supplier...</p>}>
      <SupplierDetail params={params} searchParams={searchParams} />
    </Suspense>
  );
}
