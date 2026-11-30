import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { SupplierForm } from "../supplier-forms";
import { createSupplier } from "../actions";

async function NewSupplierContent() {
  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "suppliers.create")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to add suppliers.
      </p>
    );
  }

  return (
    <div className="rounded-xl border bg-white p-4 md:p-6">
      <SupplierForm action={createSupplier} submitLabel="Save Supplier" cancelHref="/suppliers" />
    </div>
  );
}

export default function NewSupplierPage() {
  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">Add Supplier</h1>
      <Suspense fallback={<p className="text-gray-500">Loading...</p>}>
        <NewSupplierContent />
      </Suspense>
    </div>
  );
}
