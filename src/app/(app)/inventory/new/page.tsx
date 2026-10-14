import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { ItemForm } from "../item-form";
import { createItem } from "../actions";

async function NewItemContent() {
  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "inventory.manageItems")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to add items.
      </p>
    );
  }

  return (
    <div className="rounded-xl border bg-white p-4 md:p-6">
      <ItemForm
        action={createItem}
        mode="create"
        submitLabel="Save Item"
        cancelHref="/inventory"
      />
    </div>
  );
}

export default function NewItemPage() {
  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">Add Inventory Item</h1>
      <Suspense fallback={<p className="text-gray-500">Loading...</p>}>
        <NewItemContent />
      </Suspense>
    </div>
  );
}

