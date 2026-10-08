"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { toDateOnly } from "@/lib/dates";
import {
  orderSchema,
  orderFieldNames,
  parseLines,
  type OrderFormState,
  type OrderFieldName,
} from "@/validations/order";

export async function createOrder(
  _previous: OrderFormState,
  formData: FormData
): Promise<OrderFormState> {
  const user = await getCurrentUser();
  if (!user) {
    return { message: "Your session has ended. Please log in again." };
  }
  if (!can(user.role, "orders.create")) {
    return { message: "You do not have permission to create orders." };
  }

  const values = Object.fromEntries(
    orderFieldNames.map((field) => [field, String(formData.get(field) ?? "")])
  );

  const head = orderSchema.safeParse(values);
  const { lines, errors: lineErrors } = parseLines(String(formData.get("items") ?? ""));

  if (!head.success || lineErrors.length > 0) {
    const errors: Partial<Record<OrderFieldName, string>> = {};
    if (!head.success) {
      const fieldErrors = z.flattenError(head.error).fieldErrors as Record<string, string[] | undefined>;
      for (const [key, messages] of Object.entries(fieldErrors)) {
        if (messages && messages[0]) errors[key as OrderFieldName] = messages[0];
      }
    }
    return { errors, lineErrors, values };
  }

  const data = head.data;

  // The customer must belong to this factory and must not be archived.
  const customer = await prisma.customer.findFirst({
    where: { id: data.customerId, factoryId: user.factoryId, archivedAt: null },
    select: { id: true },
  });
  if (!customer) {
    return { errors: { customerId: "Customer not found" }, values };
  }

  await prisma.$transaction(async (tx) => {
    // The counter goes up by one, atomically. Two people can never get the same number.
    const factory = await tx.factory.update({
      where: { id: user.factoryId },
      data: { nextOrderNumber: { increment: 1 } },
      select: { nextOrderNumber: true },
    });

    return tx.order.create({
      data: {
        factoryId: user.factoryId,
        orderNumber: factory.nextOrderNumber - 1,
        customerId: customer.id,
        orderDate: toDateOnly(data.orderDate),
        deliveryDate: toDateOnly(data.deliveryDate),
        priority: data.priority,
        notes: data.notes || null,
        createdById: user.id,
        items: {
          create: lines.map((l) => ({
            factoryId: user.factoryId,
            boxType: l.boxType,
            sizeLabel: l.sizeLabel || null,
            length: l.length,
            width: l.width,
            height: l.height || null,
            quantity: Number(l.quantity),
            rate: l.rate,
          })),
        },
        records: {
          create: {
            factoryId: user.factoryId,
            toStatus: "PENDING",
            changedById: user.id,
          },
        },
      },
      select: { id: true },
    });
  });

  revalidatePath("/orders");
  redirect("/orders");
}

