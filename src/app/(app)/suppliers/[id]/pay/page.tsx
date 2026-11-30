import { Suspense } from "react";
import Link from "next/link";
import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { todayInKarachi } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { getSupplierBalances } from "@/lib/suppliers";
import { SupplierPaymentForm } from "../../supplier-forms";
import { createSupplierPayment } from "../../actions";

async function PayContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "suppliers.pay")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to record supplier payments.
      </p>
    );
  }

  const supplier = await prisma.supplier.findFirst({
    where: { id, factoryId: user.factoryId },
    select: { id: true, name: true },
  });
  if (!supplier) notFound();

  const balances = await getSupplierBalances(user.factoryId, supplier.id);
  const owed = balances.get(supplier.id)?.owedCents ?? 0;

  return (
    <div className="space-y-4">
      <p className="text-lg font-semibold">{supplier.name}</p>
      <p className="rounded-xl bg-gray-100 p-4 text-base">
        {owed > 0
          ? `You currently owe this supplier ${formatCents(owed)}.`
          : owed < 0
          ? `You have already paid ${formatCents(-owed)} in advance.`
          : "This supplier's khata is settled."}
      </p>
      <div className="rounded-xl border bg-white p-4 md:p-6">
        <SupplierPaymentForm
          action={createSupplierPayment.bind(null, supplier.id)}
          submissionKey={randomUUID()}
          defaultDate={todayInKarachi()}
          owedCents={owed}
          backHref={`/suppliers/${supplier.id}`}
        />
      </div>
    </div>
  );
}

export default function PayPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <div className="max-w-2xl space-y-6">
      <Link href="/suppliers" className="text-sm text-gray-600 underline">
        ← Back to Suppliers
      </Link>
      <h1 className="text-2xl font-bold">Record Payment to Supplier</h1>
      <Suspense fallback={<p className="text-gray-500">Loading...</p>}>
        <PayContent params={params} />
      </Suspense>
    </div>
  );
}
