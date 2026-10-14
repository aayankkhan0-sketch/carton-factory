"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { toDateOnly, todayInKarachi } from "@/lib/dates";
import {
  itemSchema,
  itemFieldNames,
  type ItemFormState,
  type ItemFieldName,
} from "@/validations/inventory";

function readValues(formData: FormData) {
  return Object.fromEntries(
    itemFieldNames.map((field) => [field, String(formData.get(field) ?? "")])
  );
}

function toErrors(error: z.ZodError): Partial<Record<ItemFieldName, string>> {
  const errors: Partial<Record<ItemFieldName, string>> = {};
  const fieldErrors = z.flattenError(error).fieldErrors as Record<string, string[] | undefined>;
  for (const [key, messages] of Object.entries(fieldErrors)) {
    if (messages && messages[0]) errors[key as ItemFieldName] = messages[0];
  }
  return errors;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: unknown }).code === "P2002"
  );
}

const DUPLICATE_NAME = "An item with this name already exists";

export async function createItem(
  _previous: ItemFormState,
  formData: FormData
): Promise<ItemFormState> {
  const user = await getCurrentUser();
  if (!user) return { message: "Your session has ended. Please log in again." };
  if (!can(user.role, "inventory.manageItems")) {
    return { message: "You do not have permission to add items." };
  }

  const values = readValues(formData);
  const parsed = itemSchema.safeParse(values);
  if (!parsed.success) return { errors: toErrors(parsed.error), values };

  const d = parsed.data;

  const duplicate = await prisma.inventoryItem.findFirst({
    where: { factoryId: user.factoryId, name: { equals: d.name, mode: "insensitive" } },
    select: { archivedAt: true },
  });
  if (duplicate) {
    return {
      errors: {
        name: duplicate.archivedAt
          ? "An archived item has this name. Restore it instead."
          : DUPLICATE_NAME,
      },
      values,
    };
  }

  const opening = d.openingQty === "" ? 0 : Number(d.openingQty);

  try {
    await prisma.$transaction(async (tx) => {
      const item = await tx.inventoryItem.create({
        data: {
          factoryId: user.factoryId,
          name: d.name,
          category: d.category,
          unit: d.unit,
          minStock: d.minStock === "" ? "0" : d.minStock,
          notes: d.notes || null,
        },
        select: { id: true },
      });

      if (opening > 0) {
        await tx.inventoryTransaction.create({
          data: {
            factoryId: user.factoryId,
            itemId: item.id,
            type: "STOCK_IN",
            quantityChange: d.openingQty,
            txDate: toDateOnly(todayInKarachi()),
            note: "Opening stock",
            createdById: user.id,
          },
        });
      }
    });
  } catch (error) {
    if (isUniqueViolation(error)) return { errors: { name: DUPLICATE_NAME }, values };
    throw error;
  }

  revalidatePath("/inventory");
  redirect("/inventory");
}

export async function updateItem(
  id: string,
  _previous: ItemFormState,
  formData: FormData
): Promise<ItemFormState> {
  const user = await getCurrentUser();
  if (!user) return { message: "Your session has ended. Please log in again." };
  if (!can(user.role, "inventory.manageItems")) {
    return { message: "You do not have permission to edit items." };
  }
  if (!z.uuid().safeParse(id).success) return { message: "Item not found." };

  const values = readValues(formData);
  const parsed = itemSchema.safeParse(values);
  if (!parsed.success) return { errors: toErrors(parsed.error), values };

  const d = parsed.data;

  const item = await prisma.inventoryItem.findFirst({
    where: { id, factoryId: user.factoryId },
    select: { unit: true },
  });
  if (!item) return { message: "Item not found." };

  if (item.unit !== d.unit) {
    const movements = await prisma.inventoryTransaction.count({
      where: { itemId: id, factoryId: user.factoryId },
    });
    if (movements > 0) {
      return {
        errors: { unit: "The unit cannot be changed once stock has been recorded." },
        values,
      };
    }
  }

  const duplicate = await prisma.inventoryItem.findFirst({
    where: {
      factoryId: user.factoryId,
      name: { equals: d.name, mode: "insensitive" },
      NOT: { id },
    },
    select: { id: true },
  });
  if (duplicate) return { errors: { name: DUPLICATE_NAME }, values };

  try {
    await prisma.inventoryItem.updateMany({
      where: { id, factoryId: user.factoryId },
      data: {
        name: d.name,
        category: d.category,
        unit: d.unit,
        minStock: d.minStock === "" ? "0" : d.minStock,
        notes: d.notes || null,
      },
    });
  } catch (error) {
    if (isUniqueViolation(error)) return { errors: { name: DUPLICATE_NAME }, values };
    throw error;
  }

  revalidatePath("/inventory");
  revalidatePath(`/inventory/${id}`);
  redirect(`/inventory/${id}`);
}

export async function archiveItem(id: string) {
  const user = await getCurrentUser();
  if (!user || !can(user.role, "inventory.manageItems")) return;
  if (!z.uuid().safeParse(id).success) return;

  await prisma.inventoryItem.updateMany({
    where: { id, factoryId: user.factoryId, archivedAt: null },
    data: { archivedAt: new Date() },
  });

  revalidatePath("/inventory");
  redirect("/inventory");
}

export async function restoreItem(id: string) {
  const user = await getCurrentUser();
  if (!user || !can(user.role, "inventory.manageItems")) return;
  if (!z.uuid().safeParse(id).success) return;

  await prisma.inventoryItem.updateMany({
    where: { id, factoryId: user.factoryId, archivedAt: { not: null } },
    data: { archivedAt: null },
  });

  revalidatePath("/inventory");
  revalidatePath(`/inventory/${id}`);
  redirect(`/inventory/${id}`);
}
