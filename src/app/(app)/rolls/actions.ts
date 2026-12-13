"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { toDateOnly } from "@/lib/dates";
import { formatQty } from "@/lib/inventory";
import { formatRollNumber } from "@/lib/rolls";
import type { SimpleState } from "@/lib/orders";
import { voidTransaction } from "../inventory/stock-actions";
import {
  rollFieldNames,
  useRollFieldNames,
  parseRollForm,
  parseUseRoll,
  type RollFormState,
  type UseRollFormState,
} from "@/validations/roll";

const SESSION_ENDED = "Your session has ended. Please log in again.";
const RELOAD = "Something went wrong. Please reload the page and try again.";

function hundredths(value: string | number): number {
  return Math.round(Number(value) * 100);
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: unknown }).code === "P2002"
  );
}

function refresh() {
  revalidatePath("/rolls", "layout");
  revalidatePath("/inventory", "layout");
  revalidatePath("/suppliers", "layout");
  revalidatePath("/expenses");
  revalidatePath("/orders", "layout");
}

export async function createRoll(
  _previous: RollFormState,
  formData: FormData
): Promise<RollFormState> {
  const user = await getCurrentUser();
  if (!user) return { message: SESSION_ENDED };
  if (!can(user.role, "inventory.stockIn")) {
    return { message: "You do not have permission to register rolls." };
  }

  const values = Object.fromEntries(
    rollFieldNames.map((field) => [field, String(formData.get(field) ?? "")])
  );
  const canCosts = can(user.role, "inventory.viewCosts");
  const parsed = parseRollForm(values, canCosts);
  if (!parsed.data) return { errors: parsed.errors, values };
  const d = parsed.data;

  const submissionKey = String(formData.get("submissionKey") ?? "");
  if (!z.uuid().safeParse(submissionKey).success) return { message: RELOAD, values };

  type Outcome = RollFormState & { rollId?: string };
  let outcome: Outcome;

  try {
    outcome = await prisma.$transaction(async (tx): Promise<Outcome> => {
      const item = await tx.inventoryItem.findFirst({
        where: { id: d.itemId, factoryId: user.factoryId, archivedAt: null },
        select: { id: true, unit: true },
      });
      if (!item) return { errors: { itemId: "Item not found, or it is archived" } };
      if (item.unit !== "KG") {
        return { errors: { itemId: "Rolls must be an inventory item counted in KG" } };
      }

      // Lock the item so two people registering at the same moment wait for each other.
      await tx.inventoryItem.updateMany({
        where: { id: item.id, factoryId: user.factoryId },
        data: { updatedAt: new Date() },
      });

      const already = await tx.roll.findUnique({
        where: { submissionKey },
        select: { id: true, factoryId: true },
      });
      if (already) {
        return already.factoryId === user.factoryId ? { rollId: already.id } : { message: RELOAD };
      }

      let supplier: { id: string; name: string } | null = null;
      if (d.supplierId) {
        supplier = await tx.supplier.findFirst({
          where: { id: d.supplierId, factoryId: user.factoryId, archivedAt: null },
          select: { id: true, name: true },
        });
        if (!supplier) return { errors: { supplierId: "Supplier not found, or it is archived" } };
      }

      const factory = await tx.factory.update({
        where: { id: user.factoryId },
        data: { nextRollNumber: { increment: 1 } },
        select: { nextRollNumber: true },
      });
      const rollNumber = factory.nextRollNumber - 1;

      // The roll arrives as a normal Stock In, so stock, the supplier khata and Expenses stay right.
      const stockIn = await tx.inventoryTransaction.create({
        data: {
          factoryId: user.factoryId,
          itemId: item.id,
          type: "STOCK_IN",
          quantityChange: Number(d.weightKg).toFixed(2),
          txDate: toDateOnly(d.receivedDate),
          supplierId: supplier ? supplier.id : null,
          supplierName: supplier ? supplier.name : null,
          unitCost: d.costPerKg ? Number(d.costPerKg).toFixed(2) : null,
          note: `Roll ${formatRollNumber(rollNumber)}${d.notes ? ": " + d.notes : ""}`,
          createdById: user.id,
        },
        select: { id: true },
      });

      const roll = await tx.roll.create({
        data: {
          factoryId: user.factoryId,
          rollNumber,
          itemId: item.id,
          stockInId: stockIn.id,
          millName: d.millName || null,
          millRollNo: d.millRollNo || null,
          quality: d.quality || null,
          widthInches: d.widthInches,
          submissionKey,
        },
        select: { id: true },
      });

      return { rollId: roll.id };
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const existing = await prisma.roll.findUnique({
      where: { submissionKey },
      select: { id: true },
    });
    outcome = existing ? { rollId: existing.id } : { message: RELOAD };
  }

  if (!outcome.rollId) {
    return { errors: outcome.errors, message: outcome.message, values };
  }

  refresh();
  redirect(`/rolls/${outcome.rollId}`);
}

export async function useRoll(
  rollId: string,
  _previous: UseRollFormState,
  formData: FormData
): Promise<UseRollFormState> {
  const user = await getCurrentUser();
  if (!user) return { message: SESSION_ENDED };
  if (!can(user.role, "inventory.stockOut")) {
    return { message: "You do not have permission to use rolls." };
  }
  if (!z.uuid().safeParse(rollId).success) return { message: "Roll not found." };

  const values = Object.fromEntries(
    useRollFieldNames.map((field) => [field, String(formData.get(field) ?? "")])
  );
  const parsed = parseUseRoll(values);
  if (!parsed.data) return { errors: parsed.errors, values };
  const d = parsed.data;

  const submissionKey = String(formData.get("submissionKey") ?? "");
  if (!z.uuid().safeParse(submissionKey).success) return { message: RELOAD, values };

  const quantity = Number(d.quantity).toFixed(2);

  type Outcome = UseRollFormState & { saved?: boolean };
  let outcome: Outcome;

  try {
    outcome = await prisma.$transaction(async (tx): Promise<Outcome> => {
      const basic = await tx.roll.findFirst({
        where: { id: rollId, factoryId: user.factoryId },
        select: { id: true, rollNumber: true, itemId: true, stockInId: true },
      });
      if (!basic) return { message: "Roll not found." };

      // Lock the item first, then read the roll's usage. Two people using the same
      // roll at the same moment wait for each other, so a roll can never be over-used.
      const locked = await tx.inventoryItem.updateMany({
        where: { id: basic.itemId, factoryId: user.factoryId, archivedAt: null },
        data: { updatedAt: new Date() },
      });
      if (locked.count === 0) return { message: "The inventory item is archived or missing." };

      const already = await tx.rollUsage.findUnique({
        where: { submissionKey },
        select: { factoryId: true },
      });
      if (already) {
        return already.factoryId === user.factoryId ? { saved: true } : { message: RELOAD };
      }

      const roll = await tx.roll.findFirst({
        where: { id: rollId, factoryId: user.factoryId },
        select: {
          stockIn: { select: { quantityChange: true, voidedAt: true } },
          usages: { select: { transaction: { select: { quantityChange: true, voidedAt: true } } } },
        },
      });
      if (!roll) return { message: "Roll not found." };
      if (roll.stockIn.voidedAt) return { message: "This roll has been voided." };

      const total = hundredths(roll.stockIn.quantityChange.toString());
      const used = roll.usages.reduce(
        (sum, u) =>
          u.transaction.voidedAt
            ? sum
            : sum + Math.abs(hundredths(u.transaction.quantityChange.toString())),
        0
      );
      const remaining = total - used;
      if (hundredths(quantity) > remaining) {
        return {
          errors: {
            quantity: `Only ${formatQty(remaining / 100, "KG")} is left on this roll.`,
          },
        };
      }

      // The item's own stock must also cover it (unless negative stock is allowed).
      const factory = await tx.factory.findUnique({
        where: { id: user.factoryId },
        select: { allowNegativeStock: true },
      });
      if (!factory?.allowNegativeStock) {
        const sum = await tx.inventoryTransaction.aggregate({
          where: { itemId: basic.itemId, factoryId: user.factoryId, voidedAt: null },
          _sum: { quantityChange: true },
        });
        const available = hundredths(sum._sum.quantityChange?.toString() ?? "0");
        if (hundredths(quantity) > available) {
          return {
            errors: {
              quantity: `Not enough stock of this item. Available now: ${formatQty(
                available / 100,
                "KG"
              )}.`,
            },
          };
        }
      }

      if (d.orderId) {
        const order = await tx.order.findFirst({
          where: { id: d.orderId, factoryId: user.factoryId },
          select: { id: true },
        });
        if (!order) return { errors: { orderId: "Order not found" } };
      }

      const stockOut = await tx.inventoryTransaction.create({
        data: {
          factoryId: user.factoryId,
          itemId: basic.itemId,
          type: "STOCK_OUT",
          quantityChange: "-" + quantity,
          txDate: toDateOnly(d.usedDate),
          orderId: d.orderId || null,
          note: `Roll ${formatRollNumber(basic.rollNumber)}${d.note ? ": " + d.note : ""}`,
          createdById: user.id,
        },
        select: { id: true },
      });

      await tx.rollUsage.create({
        data: {
          factoryId: user.factoryId,
          rollId,
          transactionId: stockOut.id,
          submissionKey,
        },
      });

      return { saved: true };
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    outcome = { saved: true };
  }

  if (!outcome.saved) return { errors: outcome.errors, message: outcome.message, values };

  refresh();
  redirect(`/rolls/${rollId}`);
}

export async function voidRollUsage(
  usageId: string,
  _previous: SimpleState,
  formData: FormData
): Promise<SimpleState> {
  const user = await getCurrentUser();
  if (!user) return { error: SESSION_ENDED };
  if (!can(user.role, "inventory.void")) return { error: "Only the Owner can void an entry." };
  if (!z.uuid().safeParse(usageId).success) return { error: "Entry not found." };

  const reason = String(formData.get("reason") ?? "").trim();
  if (reason.length < 3) return { error: "Please write a reason (at least 3 letters)." };
  if (reason.length > 300) return { error: "The reason is too long (300 letters maximum)." };

  const usage = await prisma.rollUsage.findFirst({
    where: { id: usageId, factoryId: user.factoryId },
    select: { transactionId: true },
  });
  if (!usage) return { error: "Entry not found." };

  // Voiding the Stock Out puts the kilos back into stock and back on the roll.
  const result = await prisma.inventoryTransaction.updateMany({
    where: { id: usage.transactionId, factoryId: user.factoryId, voidedAt: null },
    data: { voidedAt: new Date(), voidedById: user.id, voidReason: reason },
  });
  if (result.count === 0) return { error: "This entry is already voided." };

  refresh();
  return { ok: true };
}

export async function voidRoll(
  rollId: string,
  previous: SimpleState,
  formData: FormData
): Promise<SimpleState> {
  const user = await getCurrentUser();
  if (!user) return { error: SESSION_ENDED };
  if (!can(user.role, "inventory.void")) return { error: "Only the Owner can void a roll." };
  if (!z.uuid().safeParse(rollId).success) return { error: "Roll not found." };

  const roll = await prisma.roll.findFirst({
    where: { id: rollId, factoryId: user.factoryId },
    select: {
      stockInId: true,
      usages: { select: { transaction: { select: { voidedAt: true } } } },
    },
  });
  if (!roll) return { error: "Roll not found." };

  if (roll.usages.some((u) => !u.transaction.voidedAt)) {
    return { error: "This roll has been used. Void its uses first, then void the roll." };
  }

  // Same rules as voiding the Stock In in Inventory.
  const result = await voidTransaction(roll.stockInId, previous, formData);
  refresh();
  return result;
}
