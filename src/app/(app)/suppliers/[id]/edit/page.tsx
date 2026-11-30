import { Suspense } from "react";
import { notFound } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { SupplierForm } from "../../supplier-forms";
import { updateSupplier } from "../../actions";

async function EditContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "suppliers.edit")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to edit suppliers.
      </p>
    );
  }

  const supplier = await prisma.supplier.findFirst({
    where: { id, factoryId: user.factoryId },
  });
  if (!supplier) notFound();

  return (
    <div className="rounded-xl border bg-white p-4 md:p-6">
      <SupplierForm
        action={updateSupplier.bind(null, supplier.id)}
        submitLabel="Save Changes"
        cancelHref={`/suppliers/${supplier.id}`}
        initial={{
          name: supplier.name,
          type: supplier.type,
          phone: supplier.phone ?? "",
          whatsapp: supplier.whatsapp ?? "",
          address: supplier.address ?? "",
          notes: supplier.notes ?? "",
        }}
      />
    </div>
  );
}

export default function EditSupplierPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">Edit Supplier</h1>
      <Suspense fallback={<p className="text-gray-500">Loading...</p>}>
        <EditContent params={params} />
      </Suspense>
    </div>
  );
}
