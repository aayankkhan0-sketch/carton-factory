"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { toDateOnly } from "@/lib/dates";
import { formatQuoteNumber } from "@/lib/quotations";
import type { SimpleState } from "@/lib/orders";
import {
  orderSchema,
  orderFieldNames,
  parseLines,
  type OrderFormState,
  type OrderFieldName,
} from "@/validations/order";
import { parseCosting, type CostLineInput } from "@/validations/costing";
import {
  quotationSchema,
  quotationFieldNames,
  type QuotationFormState,
  type QuotationFieldName,
} from "@/validations/quotation";

function fieldErrorsOf<T extends string>(error: z.ZodError): Partial<Record<T, string>> {
  const result: Partial<Record<T, string>> = {};
  const flat = z.flattenError(error).fieldErrors as Record<string, string[] | undefined>;
  for (const [key, messages] of Object.entries(flat)) {
    if (messages && messages[0]) result[key as T] = messages[0];
  }
  return result;
}

async function materialsBelong(factoryId: string, lines: CostLineInput[]): Promise<boolean> {
  const ids = Array.from(
    new Set(lines.map((l) => l.inventoryItemId).filter((id): id is string => !!id))
  );
  if (ids.length === 0) return true;
  const found = await prisma.inventoryItem.findMany({
    where: { factoryId, id: { in: ids } },
    select: { id: true },
  });
  return found.length === ids.length;
}

// A manufacturer must be an "Other factory" supplier of this factory.
// An archived factory is only accepted if the quotation already used it.
async function manufacturerProblem(
  factoryId: string,
  manufacturerId: string,
  currentManufacturerId: string | null
): Promise<string | null> {
  const manufacturer = await prisma.supplier.findFirst({
    where: { id: manufacturerId, factoryId, type: "MANUFACTURER" },
    select: { id: true, archivedAt: true },
  });
  if (!manufacturer) return "Choose a factory from your suppliers list";
  if (manufacturer.archivedAt && manufacturer.id !== currentManufacturerId) {
    return "That factory is archived. Restore it first, or choose another";
  }
  return null;
}

function refresh(id?: string) {
  revalidatePath("/quotations");
  if (id) revalidatePath(`/quotations/${id}`);
}

export async function createQuotation(
  _previous: QuotationFormState,
  formData: FormData
): Promise<QuotationFormState> {
  const user = await getCurrentUser();
  if (!user) return { message: "Your session has ended. Please log in again." };
  if (!can(user.role, "quotations.create")) {
    return { message: "You do not have permission to create quotations." };
  }

  const values = Object.fromEntries(
    quotationFieldNames.map((field) => [field, String(formData.get(field) ?? "")])
  );

  const head = quotationSchema.safeParse(values);
  const { lines, errors: lineErrors } = parseLines(String(formData.get("items") ?? ""));
  const costing = parseCosting(
    String(formData.get("materials") ?? "[]"),
    String(formData.get("others") ?? "[]")
  );

  if (!head.success || lineErrors.length > 0 || costing.errors.length > 0) {
    return {
      errors: head.success ? {} : fieldErrorsOf<QuotationFieldName>(head.error),
      lineErrors,
      costingErrors: costing.errors,
      values,
    };
  }

  const data = head.data;

  if (data.customerId) {
    const customer = await prisma.customer.findFirst({
      where: { id: data.customerId, factoryId: user.factoryId, archivedAt: null },
      select: { id: true },
    });
    if (!customer) return { errors: { customerId: "Customer not found" }, values };
  }

  if (data.manufacturerId) {
    const problem = await manufacturerProblem(user.factoryId, data.manufacturerId, null);
    if (problem) return { errors: { manufacturerId: problem }, values };
  }

  if (!(await materialsBelong(user.factoryId, costing.lines))) {
    return {
      costingErrors: ["A selected material was not found. Please reload the page and try again."],
      values,
    };
  }

  const quotation = await prisma.$transaction(async (tx) => {
    const factory = await tx.factory.update({
      where: { id: user.factoryId },
      data: { nextQuotationNumber: { increment: 1 } },
      select: { nextQuotationNumber: true },
    });

    return tx.quotation.create({
      data: {
        factoryId: user.factoryId,
        quoteNumber: factory.nextQuotationNumber - 1,
        customerId: data.customerId || null,
        customerName: data.customerId ? null : data.customerName || null,
        quoteDate: toDateOnly(data.quoteDate),
        notes: data.notes || null,
        manufacturerId: data.manufacturerId || null,
        manufacturerRate: data.manufacturerId ? data.manufacturerRate : null,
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
        costLines:
          costing.lines.length > 0
            ? {
                create: costing.lines.map((l, index) => ({
                  factoryId: user.factoryId,
                  kind: l.kind,
                  position: index,
                  name: l.name,
                  inventoryItemId: l.inventoryItemId,
                  quantity: l.quantity,
                  unit: l.unit,
                  unitCost: l.unitCost,
                })),
              }
            : undefined,
      },
      select: { id: true },
    });
  });

  refresh();
  redirect(`/quotations/${quotation.id}`);
}

export async function updateQuotation(
  quotationId: string,
  _previous: QuotationFormState,
  formData: FormData
): Promise<QuotationFormState> {
  const user = await getCurrentUser();
  if (!user) return { message: "Your session has ended. Please log in again." };
  if (!can(user.role, "quotations.edit")) {
    return { message: "You do not have permission to edit quotations." };
  }
  if (!z.uuid().safeParse(quotationId).success) return { message: "Quotation not found." };

  const values = Object.fromEntries(
    quotationFieldNames.map((field) => [field, String(formData.get(field) ?? "")])
  );

  const head = quotationSchema.safeParse(values);
  const { lines, errors: lineErrors } = parseLines(String(formData.get("items") ?? ""));
  const costing = parseCosting(
    String(formData.get("materials") ?? "[]"),
    String(formData.get("others") ?? "[]")
  );

  if (!head.success || lineErrors.length > 0 || costing.errors.length > 0) {
    return {
      errors: head.success ? {} : fieldErrorsOf<QuotationFieldName>(head.error),
      lineErrors,
      costingErrors: costing.errors,
      values,
    };
  }

  const data = head.data;

  if (data.customerId) {
    const customer = await prisma.customer.findFirst({
      where: { id: data.customerId, factoryId: user.factoryId, archivedAt: null },
      select: { id: true },
    });
    if (!customer) return { errors: { customerId: "Customer not found" }, values };
  }

  if (data.manufacturerId) {
    const existing = await prisma.quotation.findFirst({
      where: { id: quotationId, factoryId: user.factoryId },
      select: { manufacturerId: true },
    });
    const problem = await manufacturerProblem(
      user.factoryId,
      data.manufacturerId,
      existing?.manufacturerId ?? null
    );
    if (problem) return { errors: { manufacturerId: problem }, values };
  }

  if (!(await materialsBelong(user.factoryId, costing.lines))) {
    return {
      costingErrors: ["A selected material was not found. Please reload the page and try again."],
      values,
    };
  }

  const problem = await prisma.$transaction(async (tx) => {
    // Only an open quotation can be edited. This also locks it while we change it.
    const updated = await tx.quotation.updateMany({
      where: { id: quotationId, factoryId: user.factoryId, status: "OPEN" },
      data: {
        customerId: data.customerId || null,
        customerName: data.customerId ? null : data.customerName || null,
        quoteDate: toDateOnly(data.quoteDate),
        notes: data.notes || null,
        manufacturerId: data.manufacturerId || null,
        manufacturerRate: data.manufacturerId ? data.manufacturerRate : null,
      },
    });
    if (updated.count === 0) {
      return "This quotation is no longer open, so it cannot be edited.";
    }

    await tx.quotationItem.deleteMany({
      where: { quotationId, factoryId: user.factoryId },
    });
    await tx.quotationCostLine.deleteMany({
      where: { quotationId, factoryId: user.factoryId },
    });

    await tx.quotationItem.createMany({
      data: lines.map((l) => ({
        factoryId: user.factoryId,
        quotationId,
        boxType: l.boxType,
        sizeLabel: l.sizeLabel || null,
        length: l.length,
        width: l.width,
        height: l.height || null,
        quantity: Number(l.quantity),
        rate: l.rate,
      })),
    });

    if (costing.lines.length > 0) {
      await tx.quotationCostLine.createMany({
        data: costing.lines.map((l, index) => ({
          factoryId: user.factoryId,
          quotationId,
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
    return null;
  });

  if (problem) return { message: problem, values };

  refresh(quotationId);
  redirect(`/quotations/${quotationId}`);
}

export async function discardQuotation(
  quotationId: string,
  _previous: SimpleState,
  formData: FormData
): Promise<SimpleState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Your session has ended. Please log in again." };
  if (!can(user.role, "quotations.discard")) {
    return { error: "You do not have permission to discard quotations." };
  }
  if (!z.uuid().safeParse(quotationId).success) return { error: "Quotation not found." };

  const reason = String(formData.get("reason") ?? "").trim();
  if (reason.length < 3) return { error: "Please write a reason (at least 3 letters)." };
  if (reason.length > 300) return { error: "The reason is too long (300 letters maximum)." };

  const result = await prisma.quotation.updateMany({
    where: { id: quotationId, factoryId: user.factoryId, status: "OPEN" },
    data: { status: "DISCARDED", discardedAt: new Date(), discardReason: reason },
  });
  if (result.count === 0) {
    return { error: "This quotation is no longer open." };
  }

  refresh(quotationId);
  return { ok: true };
}

export async function confirmQuotation(
  quotationId: string,
  _previous: OrderFormState,
  formData: FormData
): Promise<OrderFormState> {
  const user = await getCurrentUser();
  if (!user) return { message: "Your session has ended. Please log in again." };
  if (!can(user.role, "quotations.confirm") || !can(user.role, "orders.create")) {
    return { message: "You do not have permission to confirm quotations." };
  }
  if (!z.uuid().safeParse(quotationId).success) return { message: "Quotation not found." };

  const values = Object.fromEntries(
    orderFieldNames.map((field) => [field, String(formData.get(field) ?? "")])
  );

  const head = orderSchema.safeParse(values);
  if (!head.success) {
    return { errors: fieldErrorsOf<OrderFieldName>(head.error), values };
  }
  const data = head.data;

  const customer = await prisma.customer.findFirst({
    where: { id: data.customerId, factoryId: user.factoryId, archivedAt: null },
    select: { id: true },
  });
  if (!customer) return { errors: { customerId: "Customer not found" }, values };

  const result = await prisma.$transaction(
    async (tx): Promise<{ error?: string; orderId?: string }> => {
      // Lock the quotation. If someone else confirmed or discarded it first, stop here.
      const locked = await tx.quotation.updateMany({
        where: { id: quotationId, factoryId: user.factoryId, status: "OPEN" },
        data: { updatedAt: new Date() },
      });
      if (locked.count === 0) {
        return {
          error: "This quotation is no longer open. It may already be confirmed or discarded.",
        };
      }

      const quote = await tx.quotation.findFirst({
        where: { id: quotationId, factoryId: user.factoryId },
        include: { items: true, costLines: { orderBy: { position: "asc" } } },
      });
      if (!quote || quote.items.length === 0) return { error: "Quotation not found." };

      const factory = await tx.factory.update({
        where: { id: user.factoryId },
        data: { nextOrderNumber: { increment: 1 } },
        select: { nextOrderNumber: true },
      });

      const order = await tx.order.create({
        data: {
          factoryId: user.factoryId,
          orderNumber: factory.nextOrderNumber - 1,
          customerId: customer.id,
          orderDate: toDateOnly(data.orderDate),
          deliveryDate: toDateOnly(data.deliveryDate),
          priority: data.priority,
          notes: data.notes || null,
          // The other factory (if any) and its rate come from the quotation.
          manufacturerId: quote.manufacturerId,
          manufacturerRate: quote.manufacturerRate,
          createdById: user.id,
          items: {
            create: quote.items.map((i) => ({
              factoryId: user.factoryId,
              boxType: i.boxType,
              sizeLabel: i.sizeLabel,
              length: i.length,
              width: i.width,
              height: i.height,
              quantity: i.quantity,
              rate: i.rate,
            })),
          },
          costLines:
            quote.costLines.length > 0
              ? {
                  create: quote.costLines.map((l) => ({
                    factoryId: user.factoryId,
                    kind: l.kind,
                    position: l.position,
                    name: l.name,
                    inventoryItemId: l.inventoryItemId,
                    quantity: l.quantity,
                    unit: l.unit,
                    unitCost: l.unitCost,
                  })),
                }
              : undefined,
          records: {
            create: {
              factoryId: user.factoryId,
              toStatus: "PENDING",
              note: `Created from quotation ${formatQuoteNumber(quote.quoteNumber)}`,
              changedById: user.id,
            },
          },
        },
        select: { id: true },
      });

      await tx.quotation.update({
        where: { id: quotationId },
        data: { status: "CONFIRMED", confirmedOrderId: order.id, customerId: customer.id },
      });

      return { orderId: order.id };
    }
  );

  if (result.error || !result.orderId) {
    return { message: result.error ?? "Could not confirm the quotation.", values };
  }

  revalidatePath("/quotations");
  revalidatePath(`/quotations/${quotationId}`);
  revalidatePath("/orders");
  revalidatePath("/production");
  revalidatePath("/customers");
  redirect(`/orders/${result.orderId}`);
}
