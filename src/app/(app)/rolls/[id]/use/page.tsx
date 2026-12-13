import { Suspense } from "react";
import Link from "next/link";
import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { formatRollNumber, summarizeRoll } from "@/lib/rolls";
import { formatOrderNumber } from "@/lib/orders";
import { todayInKarachi } from "@/lib/dates";
import { UseRollForm } from "../../roll-forms";
import { useRoll } from "../../actions";

async function UseContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "inventory.stockOut")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to use rolls.
      </p>
    );
  }

  const roll = await prisma.roll.findFirst({
    where: { id, factoryId: user.factoryId },
    include: {
      item: { select: { name: true } },
      stockIn: { select: { quantityChange: true, voidedAt: true } },
      usages: { select: { transaction: { select: { quantityChange: true, voidedAt: true } } } },
    },
  });
  if (!roll) notFound();

  const backHref = `/rolls/${roll.id}`;
  const summary = summarizeRoll(roll);

  if (summary.status === "VOIDED" || summary.remainingKg <= 0) {
    return (
      <div className="space-y-3">
        <p className="rounded-lg bg-yellow-50 p-4 text-yellow-800">
          {summary.status === "VOIDED"
            ? "This roll has been voided."
            : "Nothing is left on this roll."}
        </p>
        <Link href={backHref} className="text-gray-600 underline">
          ← Back to the roll
        </Link>
      </div>
    );
  }

  const orders = await prisma.order.findMany({
    where: { factoryId: user.factoryId, status: { notIn: ["DELIVERED", "CANCELLED"] } },
    orderBy: { orderNumber: "desc" },
    take: 100,
    select: { id: true, orderNumber: true, customer: { select: { name: true } } },
  });

  return (
    <div className="space-y-4">
      <p className="rounded-xl bg-gray-100 p-4 text-base">
        <span className="font-semibold">{formatRollNumber(roll.rollNumber)}</span> ·{" "}
        {roll.item.name} ·{" "}
        <span className="font-bold">
          {summary.remainingKg.toLocaleString("en-US", { maximumFractionDigits: 2 })} kg
        </span>{" "}
        left
      </p>
      <div className="rounded-xl border bg-white p-4 md:p-6">
        <UseRollForm
          action={useRoll.bind(null, roll.id)}
          orders={orders.map((o) => ({
            id: o.id,
            label: `${formatOrderNumber(o.orderNumber)} — ${o.customer.name}`,
          }))}
          remainingKg={summary.remainingKg}
          defaultDate={todayInKarachi()}
          submissionKey={randomUUID()}
          backHref={backHref}
        />
      </div>
    </div>
  );
}

export default function UseRollPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <div className="max-w-2xl space-y-6">
      <Link href="/rolls" className="text-sm text-gray-600 underline">
        ← Back to Rolls
      </Link>
      <h1 className="text-2xl font-bold">Use Roll</h1>
      <Suspense fallback={<p className="text-gray-500">Loading...</p>}>
        <UseContent params={params} />
      </Suspense>
    </div>
  );
}
