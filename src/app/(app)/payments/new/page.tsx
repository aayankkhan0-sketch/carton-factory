import { Suspense } from "react";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { getOpenOrders } from "@/lib/balances";
import { formatOrderNumber } from "@/lib/orders";
import { formatCents } from "@/lib/money";
import { todayInKarachi } from "@/lib/dates";
import { PaymentForm } from "../payment-form";
import { createPayment } from "../actions";

type SearchParams = Promise<{ customer?: string; order?: string }>;

async function NewPaymentContent({ searchParams }: { searchParams: SearchParams }) {
  const { customer, order } = await searchParams;

  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "payments.create")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to record payments.
      </p>
    );
  }

  const openOrders = await getOpenOrders(user.factoryId);

  let initialCustomerId = "";
  let initialOrderId = "";

  if (order && z.uuid().safeParse(order).success) {
    const match = openOrders.find((o) => o.id === order);
    if (match) {
      initialOrderId = match.id;
      initialCustomerId = match.customerId;
    }
  }
  if (!initialCustomerId && customer && z.uuid().safeParse(customer).success) {
    initialCustomerId = customer;
  }

  const customers = await prisma.customer.findMany({
    where: {
      factoryId: user.factoryId,
      OR: [
        { archivedAt: null },
        ...(initialCustomerId ? [{ id: initialCustomerId }] : []),
      ],
    },
    orderBy: { name: "asc" },
    select: { id: true, name: true, companyName: true },
    take: 500,
  });

  if (!customers.some((c) => c.id === initialCustomerId)) initialCustomerId = "";

  const orderOptions = openOrders.map((o) => ({
    id: o.id,
    customerId: o.customerId,
    balanceCents: o.balanceCents,
    label: `${formatOrderNumber(o.orderNumber)} — balance ${formatCents(o.balanceCents)}`,
  }));

  if (customers.length === 0) {
    return (
      <p className="rounded-lg bg-yellow-50 p-4 text-yellow-800">
        You need at least one customer before recording a payment.
      </p>
    );
  }

  return (
    <div className="rounded-xl border bg-white p-4 md:p-6">
      <PaymentForm
        action={createPayment}
        customers={customers}
        orders={orderOptions}
        defaultDate={todayInKarachi()}
        initialCustomerId={initialCustomerId}
        initialOrderId={initialOrderId}
        backHref="/payments"
      />
    </div>
  );
}

export default function NewPaymentPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">Record Payment</h1>
      <Suspense fallback={<p className="text-gray-500">Loading...</p>}>
        <NewPaymentContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

