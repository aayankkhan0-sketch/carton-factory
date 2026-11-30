"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can, type Permission } from "@/lib/permissions";
import { toDateOnly } from "@/lib/dates";
import { formatQty } from "@/lib/inventory";
import type { SimpleState } from "@/lib/orders";
import {
  parseStockForm,
  stockFieldNames,
  type StockFormState,
  type StockKind,
} from "@/validations/stock";

function hundredths(value: string | number): number {
  return Math.round(Number(value) * 100);
}

function refresh(itemId: string) {
  revalidatePath("/inventory");
  revalidatePath(`/inventory/${itemId}`);
  revalidatePath("/suppliers", "layout");
  revalidatePath("/expenses");
}

async function record(
  kind: StockKind,
  itemId: string,
  formData: FormData
): Promise<StockFormState> {
  const user = await getCurrentUser();
  if (!user) return { message: "Your session has ended. Please log in again." };

  const permission: Permission =
    kind === "in" ? "inventory.stockIn" : kind === "out" ? "inventory.stockOut" : "inventory.adjust";
  if (!can(user.role, permission)) {
    return { message: "You do not have permission to do this." };
  }
  if (!z.uuid().safeParse(itemId).success) return { message: "Item not found." };

  const values = Object.fromEntries(
    stockFieldNames.map((field) => [field, String(formData.get(field) ?? "")])
  );

  const item = await prisma.inventoryItem.findFirst({
    where: { id: itemId, factoryId: user.factoryId },
    select: { unit: true, archivedAt: true },
  });
  if (!item) return { message: "Item not found.", values };
  if (item.archivedAt) {
    return { message: "This item is archived. Restore it before recording stock.", values };
  }

  const canCosts = can(user.role, "inventory.viewCosts");
  const parsed = parseStockForm(kind, item.unit, canCosts, values);
  if (!parsed.data) return { errors: parsed.errors, values };
  const d = parsed.data;

  const quantity = Number(d.quantity).toFixed(2);
  const reducesStock = kind === "out" || (kind === "adjust" && d.direction === "decrease");

  const outcome = await prisma.$transaction(async (tx): Promise<StockFormState> => {
    // Lock this item. A second person recording at the same moment waits here,
    // so two people can never take the same stock twice.
    const locked = await tx.inventoryItem.updateMany({
      where: { id: itemId, factoryId: user.factoryId, archivedAt: null },
      data: { updatedAt: new Date() },
    });
    if (locked.count === 0) return { message: "Item not found or archived." };

    if (reducesStock) {
      const factory = await tx.factory.findUnique({
        where: { id: user.factoryId },
        select: { allowNegativeStock: true },
      });
      if (!factory?.allowNegativeStock) {
        const sum = await tx.inventoryTransaction.aggregate({
          where: { itemId, factoryId: user.factoryId, voidedAt: null },
          _sum: { quantityChange: true },
        });
        const available = hundredths(sum._sum.quantityChange?.toString() ?? "0");
        if (hundredths(quantity) > available) {
          return {
            errors: {
              quantity: `Not enough stock. Available now: ${formatQty(available / 100, item.unit)}.`,
            },
          };
        }
      }
    }

    if (kind === "out" && d.orderId) {
      const order = await tx.order.findFirst({
        where: { id: d.orderId, factoryId: user.factoryId },
        select: { id: true },
      });
      if (!order) return { errors: { orderId: "Order not found" } };
    }

    // The supplier must belong to this factory and must not be archived.
    let supplier: { id: string; name: string } | null = null;
    if (kind === "in" && d.supplierId) {
      supplier = await tx.supplier.findFirst({
        where: { id: d.supplierId, factoryId: user.factoryId, archivedAt: null },
        select: { id: true, name: true },
      });
      if (!supplier) return { errors: { supplierId: "Supplier not found, or it is archived" } };
    }

    await tx.inventoryTransaction.create({
      data: {
        factoryId: user.factoryId,
        itemId,
        type: kind === "in" ? "STOCK_IN" : kind === "out" ? "STOCK_OUT" : "ADJUSTMENT",
        quantityChange: reducesStock ? "-" + quantity : quantity,
        txDate: toDateOnly(d.txDate),
        orderId: kind === "out" && d.orderId ? d.orderId : null,
        supplierId: supplier ? supplier.id : null,
        supplierName:
          kind === "in" ? (supplier ? supplier.name : d.supplierName || null) : null,
        unitCost: kind === "in" && d.unitCost ? Number(d.unitCost).toFixed(2) : null,
        note: d.note || null,
        createdById: user.id,
      },
    });

    return {};
  });

  if (outcome.errors || outcome.message) return { ...outcome, values };

  refresh(itemId);
  redirect(`/inventory/${itemId}`);
}

export async function recordStockIn(
  itemId: string,
  _previous: StockFormState,
  formData: FormData
): Promise<StockFormState> {
  return record("in", itemId, formData);
}

export async function recordStockOut(
  itemId: string,
  _previous: StockFormState,
  formData: FormData
): Promise<StockFormState> {
  return record("out", itemId, formData);
}

export async function recordAdjustment(
  itemId: string,
  _previous: StockFormState,
  formData: FormData
): Promise<StockFormState> {
  return record("adjust", itemId, formData);
}

export async function voidTransaction(
  transactionId: string,
  _previous: SimpleState,
  formData: FormData
): Promise<SimpleState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Your session has ended. Please log in again." };
  if (!can(user.role, "inventory.void")) return { error: "Only the Owner can void an entry." };
  if (!z.uuid().safeParse(transactionId).success) return { error: "Entry not found." };

  const reason = String(formData.get("reason") ?? "").trim();
  if (reason.length < 3) return { error: "Please write a reason (at least 3 letters)." };
  if (reason.length > 300) return { error: "The reason is too long (300 letters maximum)." };

  const result = await prisma.$transaction(
    async (tx): Promise<{ error?: string; itemId?: string }> => {
      const entry = await tx.inventoryTransaction.findFirst({
        where: { id: transactionId, factoryId: user.factoryId },
        select: {
          itemId: true,
          quantityChange: true,
          voidedAt: true,
          item: { select: { unit: true } },
        },
      });
      if (!entry) return { error: "Entry not found." };
      if (entry.voidedAt) return { error: "This entry is already voided." };

      const locked = await tx.inventoryItem.updateMany({
        where: { id: entry.itemId, factoryId: user.factoryId },
        data: { updatedAt: new Date() },
      });
      if (locked.count === 0) return { error: "Item not found." };

      const change = hundredths(entry.quantityChange.toString());

      // Voiding an entry that ADDED stock removes that stock again.
      if (change > 0) {
        const factory = await tx.factory.findUnique({
          where: { id: user.factoryId },
          select: { allowNegativeStock: true },
        });
        if (!factory?.allowNegativeStock) {
          const sum = await tx.inventoryTransaction.aggregate({
            where: { itemId: entry.itemId, factoryId: user.factoryId, voidedAt: null },
            _sum: { quantityChange: true },
          });
          const current = hundredths(sum._sum.quantityChange?.toString() ?? "0");
          if (current - change < 0) {
            return {
              error: `Cannot void this entry: some of that stock has already been used. Current stock is only ${formatQty(
                current / 100,
                entry.item.unit
              )}.`,
            };
          }
        }
      }

      const voided = await tx.inventoryTransaction.updateMany({
        where: { id: transactionId, factoryId: user.factoryId, voidedAt: null },
        data: { voidedAt: new Date(), voidedById: user.id, voidReason: reason },
      });
      if (voided.count === 0) return { error: "This entry is already voided." };

      return { itemId: entry.itemId };
    }
  );

  if (result.error || !result.itemId) return { error: result.error ?? "Could not void the entry." };

  refresh(result.itemId);
  return { ok: true };
}
