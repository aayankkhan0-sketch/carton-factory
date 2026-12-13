import { Suspense } from "react";
import Link from "next/link";
import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { todayInKarachi } from "@/lib/dates";
import { SupplierBillForm } from "../../supplier-forms";
import { createSupplierBill } from "../../actions";

async function BillContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "suppliers.bill")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to add bills.
      </p>
    );
  }

  const supplier = await prisma.supplier.findFirst({
    where: { id, factoryId: user.factoryId },
    select: { id: true, name: true },
  });
  if (!supplier) notFound();

  const categories = await prisma.expenseCategory.findMany({
    where: { factoryId: user.factoryId, archivedAt: null },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  if (categories.length === 0) {
    return (
      <div className="rounded-xl border bg-white p-6 text-center">
        <p className="mb-3 text-gray-600">You need at least one expense category first.</p>
        <Link
          href="/expenses/categories"
          className="inline-flex h-11 items-center rounded-md bg-blue-600 px-5 text-base font-medium text-white hover:bg-blue-700"
        >
          Manage Categories
        </Link>
      </div>
    );
  }

  const defaultCategoryId =
    categories.find((c) => c.name === "Miscellaneous")?.id ?? categories[0].id;

  return (
    <div className="space-y-4">
      <p className="text-lg font-semibold">{supplier.name}</p>
      <div className="rounded-xl border bg-white p-4 md:p-6">
        <SupplierBillForm
          action={createSupplierBill.bind(null, supplier.id)}
          categories={categories}
          defaultCategoryId={defaultCategoryId}
          submissionKey={randomUUID()}
          defaultDate={todayInKarachi()}
          backHref={`/suppliers/${supplier.id}`}
        />
      </div>
    </div>
  );
}

export default function BillPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <div className="max-w-2xl space-y-6">
      <Link href="/suppliers" className="text-sm text-gray-600 underline">
        ← Back to Suppliers
      </Link>
      <h1 className="text-2xl font-bold">Add Bill</h1>
      <Suspense fallback={<p className="text-gray-500">Loading...</p>}>
        <BillContent params={params} />
      </Suspense>
    </div>
  );
}


