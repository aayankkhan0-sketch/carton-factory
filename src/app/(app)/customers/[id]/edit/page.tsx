import { Suspense } from "react";
import { notFound } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { CustomerForm } from "../../customer-form";
import { updateCustomer } from "../../actions";

async function EditContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "customers.edit")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to edit customers.
      </p>
    );
  }

  const customer = await prisma.customer.findFirst({
    where: { id, factoryId: user.factoryId },
  });
  if (!customer) notFound();

  return (
    <div className="rounded-xl border bg-white p-4 md:p-6">
      <CustomerForm
        action={updateCustomer.bind(null, customer.id)}
        submitLabel="Save Changes"
        initial={{
          name: customer.name,
          companyName: customer.companyName ?? "",
          phone: customer.phone ?? "",
          whatsapp: customer.whatsapp ?? "",
          address: customer.address ?? "",
          notes: customer.notes ?? "",
        }}
      />
    </div>
  );
}

export default function EditCustomerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">Edit Customer</h1>
      <Suspense fallback={<p className="text-gray-500">Loading...</p>}>
        <EditContent params={params} />
      </Suspense>
    </div>
  );
}

