import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { formatChallanNumber } from "@/lib/challans";
import { updateChallan } from "../../actions";
import { ChallanEditForm } from "../../challan-edit-form";

async function EditContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const user = await getCurrentUser();
  if (!user) return null;

  if (!can(user.role, "orders.deliver")) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-red-700">
        You do not have permission to change challans.
      </p>
    );
  }

  const delivery = await prisma.delivery.findFirst({
    where: { id, factoryId: user.factoryId },
    select: {
      id: true,
      challanNumber: true,
      voidedAt: true,
      driverId: true,
      vehicleNumber: true,
      freight: true,
    },
  });
  if (!delivery) notFound();

  const backHref = `/challans/${delivery.id}`;

  if (delivery.voidedAt) {
    return (
      <div className="space-y-3">
        <p className="rounded-lg bg-yellow-50 p-4 text-yellow-800">
          This delivery was voided, so its challan cannot be changed.
        </p>
        <Link href={backHref} className="text-gray-600 underline">
          ← Back to the challan
        </Link>
      </div>
    );
  }

  const drivers = await prisma.supplier.findMany({
    where: {
      factoryId: user.factoryId,
      type: "DRIVER",
      OR: [{ archivedAt: null }, ...(delivery.driverId ? [{ id: delivery.driverId }] : [])],
    },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
    take: 300,
  });

  return (
    <div className="space-y-4">
      <p className="text-lg font-semibold">{formatChallanNumber(delivery.challanNumber)}</p>
      <div className="rounded-xl border bg-white p-4 md:p-6">
        <ChallanEditForm
          action={updateChallan.bind(null, delivery.id)}
          drivers={drivers}
          initialDriverId={delivery.driverId ?? ""}
          initialVehicle={delivery.vehicleNumber ?? ""}
          initialFreight={delivery.freight ? delivery.freight.toString() : ""}
          backHref={backHref}
        />
      </div>
    </div>
  );
}

export default function EditChallanPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">Edit Transport Details</h1>
      <Suspense fallback={<p className="text-gray-500">Loading...</p>}>
        <EditContent params={params} />
      </Suspense>
    </div>
  );
}
