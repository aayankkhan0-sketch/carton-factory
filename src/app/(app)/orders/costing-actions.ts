"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { parseCosting, type CostingFormState } from "@/validations/costing";

export async function updateOrderCosting(
  orderId: string,
  _previous: CostingFormState,
  formData: FormData
): Promise<CostingFormState> {
  const user = await getCurrentUser();
  if (!user) return { message: "Your session has ended. Please log in again." };
  if (!can(user.role, "orders.editCosting")) {
    return { message: "You do not have permission to edit costing." };
  }
  if (!z.uuid().safeParse(orderId).success) return { message: "Order not found." };

  const costing = parseCosting(
    String(formData.get("materials") ?? "[]"),
    String(formData.get("others") ?? "[]")
  );
  if (costing.errors.length > 0) return { costingErrors: costing.errors };

  const itemIds = Array.from(
    new Set(costing.lines.map((l) => l.inventoryItemId).filter((id): id is string => !!id))
  );
  if (itemIds.length > 0) {
    const found = await prisma.inventoryItem.findMany({
      where: { factoryId: user.factoryId, id: { in: itemIds } },
      select: { id: true },
    });
    if (found.length !== itemIds.length) {
      return {
        costingErrors: ["A selected material was not found. Please reload the page and try again."],
      };
    }
  }

  const problem = await prisma.$transaction(async (tx) => {
    const order = await tx.order.findFirst({
      where: { id: orderId, factoryId: user.factoryId },
      select: { status: true },
    });
    if (!order) return "Order not found.";
    if (order.status === "CANCELLED") {
      return "This order is cancelled, so its costing can no longer be changed.";
    }

    await tx.orderCostLine.deleteMany({ where: { orderId, factoryId: user.factoryId } });

    if (costing.lines.length > 0) {
      await tx.orderCostLine.createMany({
        data: costing.lines.map((l, index) => ({
          factoryId: user.factoryId,
          orderId,
          kind: l.kind,
          position: index,
          name: l.name,
          inventoryItemId: l.inventoryItemId,
          quantity: l.quantity,
          unit: l.unit,
          unitCost: l.unitCost,
        })),
      });
    }

    await tx.productionRecord.create({
      data: {
        factoryId: user.factoryId,
        orderId,
        fromStatus: order.status,
        toStatus: order.status,
        note: "Costing edited",
        changedById: user.id,
      },
    });
    return null;
  });

  if (problem) return { message: problem };

  revalidatePath("/orders");
  revalidatePath(`/orders/${orderId}`);
  redirect(`/orders/${orderId}`);
}

