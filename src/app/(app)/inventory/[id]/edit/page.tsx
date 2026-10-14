import { Suspense } from "react";
import { notFound } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { ItemForm } from "../../item-form";
import { updateItem } from "../../actions";

async function EditContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "inventory.manageItems")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to edit items.
      </p>
    );
  }

  const item = await prisma.inventoryItem.findFirst({
    where: { id, factoryId: user.factoryId },
  });
  if (!item) notFound();

  const movements = await prisma.inventoryTransaction.count({
    where: { itemId: item.id, factoryId: user.factoryId },
  });

  return (
    <div className="rounded-xl border bg-white p-4 md:p-6">
      <ItemForm
        action={updateItem.bind(null, item.id)}
        mode="edit"
        unitLocked={movements > 0}
        submitLabel="Save Changes"
        cancelHref={`/inventory/${item.id}`}
        initial={{
          name: item.name,
          category: item.category,
          unit: item.unit,
          minStock: item.minStock.toString(),
          notes: item.notes ?? "",
        }}
      />
    </div>
  );
}

export default function EditItemPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">Edit Inventory Item</h1>
      <Suspense fallback={<p className="text-gray-500">Loading...</p>}>
        <EditContent params={params} />
      </Suspense>
    </div>
  );
}

