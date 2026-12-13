import { Suspense } from "react";
import Link from "next/link";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { todayInKarachi } from "@/lib/dates";
import { SUPPLIER_TYPE_LABELS } from "@/lib/supplier-types";
import { RollForm } from "../roll-forms";
import { createRoll } from "../actions";

async function NewRollContent() {
  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "inventory.stockIn")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to register rolls.
      </p>
    );
  }

  const items = await prisma.inventoryItem.findMany({
    where: { factoryId: user.factoryId, archivedAt: null, unit: "KG" },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  if (items.length === 0) {
    return (
      <div className="rounded-xl border bg-white p-6 text-center">
        <p className="mb-3 text-gray-600">
          Rolls need an inventory item that is counted in <strong>KG</strong> (for example Kraft
          Paper). Add one first.
        </p>
        <Link
          href="/inventory/new"
          className="inline-flex h-11 items-center rounded-md bg-blue-600 px-5 text-base font-medium text-white hover:bg-blue-700"
        >
          Add Inventory Item
        </Link>
      </div>
    );
  }

  const suppliers = await prisma.supplier.findMany({
    where: { factoryId: user.factoryId, archivedAt: null },
    orderBy: { name: "asc" },
    select: { id: true, name: true, type: true },
    take: 300,
  });

  return (
    <div className="rounded-xl border bg-white p-4 md:p-6">
      <RollForm
        action={createRoll}
        items={items}
        suppliers={suppliers.map((s) => ({
          id: s.id,
          name: s.name,
          typeLabel: SUPPLIER_TYPE_LABELS[s.type],
        }))}
        canViewCosts={can(user.role, "inventory.viewCosts")}
        defaultDate={todayInKarachi()}
        submissionKey={randomUUID()}
        backHref="/rolls"
      />
    </div>
  );
}

export default function NewRollPage() {
  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">Register Roll</h1>
      <Suspense fallback={<p className="text-gray-500">Loading...</p>}>
        <NewRollContent />
      </Suspense>
    </div>
  );
}
