import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { todayInKarachi } from "@/lib/dates";
import { getMaterialOptions } from "@/lib/material-options";
import { QuotationForm } from "../quotation-form";
import { createQuotation } from "../actions";

async function NewQuotationContent() {
  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "quotations.create")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to create quotations.
      </p>
    );
  }

  const customers = await prisma.customer.findMany({
    where: { factoryId: user.factoryId, archivedAt: null },
    orderBy: { name: "asc" },
    select: { id: true, name: true, companyName: true },
    take: 500,
  });
  const manufacturers = await prisma.supplier.findMany({
    where: { factoryId: user.factoryId, type: "MANUFACTURER", archivedAt: null },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
    take: 300,
  });
  const materials = await getMaterialOptions(user.factoryId, can(user.role, "inventory.viewCosts"));

  return (
    <div className="rounded-xl border bg-white p-4 md:p-6">
      <QuotationForm
        action={createQuotation}
        customers={customers}
        manufacturers={manufacturers}
        materials={materials}
        defaultDate={todayInKarachi()}
        submitLabel="Save Quotation"
        cancelHref="/quotations"
      />
    </div>
  );
}

export default function NewQuotationPage() {
  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold">New Quotation</h1>
      <Suspense fallback={<p className="text-gray-500">Loading...</p>}>
        <NewQuotationContent />
      </Suspense>
    </div>
  );
}
