import { Suspense } from "react";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { todayInKarachi } from "@/lib/dates";
import { getMaterialOptions } from "@/lib/material-options";
import { OrderForm } from "../order-form";
import { createOrder } from "../actions";

async function NewOrderContent() {
  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "orders.create")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to create orders.
      </p>
    );
  }

  const customers = await prisma.customer.findMany({
    where: { factoryId: user.factoryId, archivedAt: null },
    orderBy: { name: "asc" },
    select: { id: true, name: true, companyName: true },
    take: 500,
  });

  if (customers.length === 0) {
    return (
      <div className="rounded-xl border bg-white p-6 text-center">
        <p className="mb-3 text-gray-600">You need at least one customer before creating an order.</p>
        <Link
          href="/customers/new"
          className="inline-flex h-11 items-center rounded-md bg-blue-600 px-5 text-base font-medium text-white hover:bg-blue-700"
        >
          Add Customer
        </Link>
      </div>
    );
  }

  const manufacturers = await prisma.supplier.findMany({
    where: { factoryId: user.factoryId, type: "MANUFACTURER", archivedAt: null },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
    take: 300,
  });

  const canCosting = can(user.role, "orders.editCosting");
  const materials = canCosting
    ? await getMaterialOptions(user.factoryId, can(user.role, "inventory.viewCosts"))
    : [];

  return (
    <div className="rounded-xl border bg-white p-4 md:p-6">
      <OrderForm
        action={createOrder}
        customers={customers}
        manufacturers={manufacturers}
        defaultOrderDate={todayInKarachi()}
        showCosting={canCosting}
        materials={materials}
      />
    </div>
  );
}

export default function NewOrderPage() {
  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold">New Order</h1>
      <Suspense fallback={<p className="text-gray-500">Loading...</p>}>
        <NewOrderContent />
      </Suspense>
    </div>
  );
}
