"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { parseTransport, syncFreightBill } from "@/lib/challans";
import type { SimpleState } from "@/lib/orders";

export async function updateChallan(
  deliveryId: string,
  _previous: SimpleState,
  formData: FormData
): Promise<SimpleState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Your session has ended. Please log in again." };
  if (!can(user.role, "orders.deliver")) {
    return { error: "You do not have permission to change challans." };
  }
  if (!z.uuid().safeParse(deliveryId).success) return { error: "Challan not found." };

  const transport = parseTransport({
    driverId: String(formData.get("driverId") ?? ""),
    vehicleNumber: String(formData.get("vehicleNumber") ?? ""),
    freight: String(formData.get("freight") ?? ""),
  });
  if (!transport.data) return { error: transport.error ?? "Check the transport details." };
  const { driverId, vehicleNumber, freight } = transport.data;

  const problem = await prisma.$transaction(async (tx) => {
    const delivery = await tx.delivery.findFirst({
      where: { id: deliveryId, factoryId: user.factoryId },
      select: { id: true, voidedAt: true, driverId: true, orderId: true },
    });
    if (!delivery) return "Challan not found.";
    if (delivery.voidedAt) return "This delivery was voided, so its challan cannot be changed.";

    if (driverId) {
      const driver = await tx.supplier.findFirst({
        where: { id: driverId, factoryId: user.factoryId, type: "DRIVER" },
        select: { id: true, archivedAt: true },
      });
      if (!driver) {
        return "Choose a driver from your suppliers list (supplier type: Driver / transporter).";
      }
      if (driver.archivedAt && driver.id !== delivery.driverId) {
        return "That driver is archived. Restore the driver first, or choose another.";
      }
    }

    await tx.delivery.updateMany({
      where: { id: deliveryId, factoryId: user.factoryId, voidedAt: null },
      data: {
        driverId: driverId || null,
        vehicleNumber: vehicleNumber || null,
        freight: freight ? Number(freight).toFixed(2) : null,
      },
    });

    // The driver's bill follows the challan.
    await syncFreightBill(tx, user.factoryId, deliveryId, user.id);
    return null;
  });

  if (problem) return { error: problem };

  revalidatePath("/challans", "layout");
  revalidatePath("/suppliers", "layout");
  revalidatePath("/expenses");
  revalidatePath("/orders", "layout");
  redirect(`/challans/${deliveryId}`);
}
