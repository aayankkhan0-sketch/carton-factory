"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { toDateOnly } from "@/lib/dates";
import { METHOD_LABELS } from "@/lib/payments";
import type { SimpleState } from "@/lib/orders";
import {
  supplierFieldNames,
  supplierPaymentFieldNames,
  supplierBillFieldNames,
  parseSupplierForm,
  parseSupplierPayment,
  parseSupplierBill,
  type SupplierFormState,
  type SupplierPaymentFormState,
  type SupplierBillFormState,
} from "@/validations/supplier";

const DUPLICATE_NAME = "A supplier with this name already exists";
const SESSION_ENDED = "Your session has ended. Please log in again.";
const RELOAD = "Something went wrong. Please reload the page and try again.";

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: unknown }).code === "P2002"
  );
}

function refresh(supplierId?: string) {
  revalidatePath("/suppliers");
  if (supplierId) revalidatePath(`/suppliers/${supplierId}`);
  revalidatePath("/expenses");
  revalidatePath("/reports", "layout");
}

export async function createSupplier(
  _previous: SupplierFormState,
  formData: FormData
): Promise<SupplierFormState> {
  const user = await getCurrentUser();
  if (!user) return { message: SESSION_ENDED };
  if (!can(user.role, "suppliers.create")) {
    return { message: "You do not have permission to add suppliers." };
  }

  const values = Object.fromEntries(
    supplierFieldNames.map((field) => [field, String(formData.get(field) ?? "")])
  );
  const parsed = parseSupplierForm(values);
  if (!parsed.data) return { errors: parsed.errors, values };
  const d = parsed.data;

  const duplicate = await prisma.supplier.findFirst({
    where: { factoryId: user.factoryId, name: { equals: d.name, mode: "insensitive" } },
    select: { archivedAt: true },
  });
  if (duplicate) {
    return {
      errors: {
        name: duplicate.archivedAt
          ? "An archived supplier has this name. Restore it instead."
          : DUPLICATE_NAME,
      },
      values,
    };
  }

  let supplierId: string;
  try {
    const created = await prisma.supplier.create({
      data: {
        factoryId: user.factoryId,
        name: d.name,
        type: d.type,
        phone: d.phone || null,
        whatsapp: d.whatsapp || null,
        address: d.address || null,
        notes: d.notes || null,
      },
      select: { id: true },
    });
    supplierId = created.id;
  } catch (error) {
    if (isUniqueViolation(error)) return { errors: { name: DUPLICATE_NAME }, values };
    throw error;
  }

  refresh();
  redirect(`/suppliers/${supplierId}`);
}

export async function updateSupplier(
  id: string,
  _previous: SupplierFormState,
  formData: FormData
): Promise<SupplierFormState> {
  const user = await getCurrentUser();
  if (!user) return { message: SESSION_ENDED };
  if (!can(user.role, "suppliers.edit")) {
    return { message: "You do not have permission to edit suppliers." };
  }
  if (!z.uuid().safeParse(id).success) return { message: "Supplier not found." };

  const values = Object.fromEntries(
    supplierFieldNames.map((field) => [field, String(formData.get(field) ?? "")])
  );
  const parsed = parseSupplierForm(values);
  if (!parsed.data) return { errors: parsed.errors, values };
  const d = parsed.data;

  const duplicate = await prisma.supplier.findFirst({
    where: {
      factoryId: user.factoryId,
      name: { equals: d.name, mode: "insensitive" },
      NOT: { id },
    },
    select: { id: true },
  });
  if (duplicate) return { errors: { name: DUPLICATE_NAME }, values };

  try {
    const result = await prisma.supplier.updateMany({
      where: { id, factoryId: user.factoryId },
      data: {
        name: d.name,
        type: d.type,
        phone: d.phone || null,
        whatsapp: d.whatsapp || null,
        address: d.address || null,
        notes: d.notes || null,
      },
    });
    if (result.count === 0) return { message: "Supplier not found.", values };
  } catch (error) {
    if (isUniqueViolation(error)) return { errors: { name: DUPLICATE_NAME }, values };
    throw error;
  }

  refresh(id);
  redirect(`/suppliers/${id}`);
}

export async function archiveSupplier(id: string) {
  const user = await getCurrentUser();
  if (!user || !can(user.role, "suppliers.archive")) return;
  if (!z.uuid().safeParse(id).success) return;

  await prisma.supplier.updateMany({
    where: { id, factoryId: user.factoryId, archivedAt: null },
    data: { archivedAt: new Date() },
  });

  refresh(id);
  redirect("/suppliers");
}

export async function restoreSupplier(id: string) {
  const user = await getCurrentUser();
  if (!user || !can(user.role, "suppliers.archive")) return;
  if (!z.uuid().safeParse(id).success) return;

  await prisma.supplier.updateMany({
    where: { id, factoryId: user.factoryId, archivedAt: { not: null } },
    data: { archivedAt: null },
  });

  refresh(id);
  redirect(`/suppliers/${id}`);
}

export async function createSupplierPayment(
  supplierId: string,
  _previous: SupplierPaymentFormState,
  formData: FormData
): Promise<SupplierPaymentFormState> {
  const user = await getCurrentUser();
  if (!user) return { message: SESSION_ENDED };
  if (!can(user.role, "suppliers.pay")) {
    return { message: "You do not have permission to record supplier payments." };
  }
  if (!z.uuid().safeParse(supplierId).success) return { message: "Supplier not found." };

  const values = Object.fromEntries(
    supplierPaymentFieldNames.map((field) => [field, String(formData.get(field) ?? "")])
  );
  const parsed = parseSupplierPayment(values);
  if (!parsed.data) return { errors: parsed.errors, values };
  const d = parsed.data;

  const submissionKey = String(formData.get("submissionKey") ?? "");
  if (!z.uuid().safeParse(submissionKey).success) return { message: RELOAD, values };

  type Outcome = SupplierPaymentFormState & { saved?: boolean };
  let outcome: Outcome;

  try {
    outcome = await prisma.$transaction(async (tx): Promise<Outcome> => {
      // Lock this supplier, so two people saving at the same moment wait for each other.
      const locked = await tx.supplier.updateMany({
        where: { id: supplierId, factoryId: user.factoryId },
        data: { updatedAt: new Date() },
      });
      if (locked.count === 0) return { message: "Supplier not found." };

      const already = await tx.supplierPayment.findUnique({
        where: { submissionKey },
        select: { factoryId: true },
      });
      if (already) {
        return already.factoryId === user.factoryId ? { saved: true } : { message: RELOAD };
      }

      if (d.referenceNo) {
        const duplicate = await tx.supplierPayment.findFirst({
          where: {
            factoryId: user.factoryId,
            method: d.method,
            referenceNo: { equals: d.referenceNo, mode: "insensitive" },
            voidedAt: null,
          },
          select: { id: true },
        });
        if (duplicate) {
          return {
            errors: {
              referenceNo: `This reference number was already used for a ${METHOD_LABELS[
                d.method
              ].toLowerCase()} payment.`,
            },
          };
        }
      }

      await tx.supplierPayment.create({
        data: {
          factoryId: user.factoryId,
          supplierId,
          amount: Number(d.amount).toFixed(2),
          paymentDate: toDateOnly(d.paymentDate),
          method: d.method,
          referenceNo: d.referenceNo || null,
          notes: d.notes || null,
          submissionKey,
          createdById: user.id,
        },
      });

      return { saved: true };
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    // Either a double-click or a clash on the reference number.
    const exists = await prisma.supplierPayment.findUnique({
      where: { submissionKey },
      select: { id: true },
    });
    outcome = exists
      ? { saved: true }
      : { errors: { referenceNo: "This reference number was already used." } };
  }

  if (!outcome.saved) return { errors: outcome.errors, message: outcome.message, values };

  refresh(supplierId);
  redirect(`/suppliers/${supplierId}`);
}

export async function voidSupplierPayment(
  paymentId: string,
  _previous: SimpleState,
  formData: FormData
): Promise<SimpleState> {
  const user = await getCurrentUser();
  if (!user) return { error: SESSION_ENDED };
  if (!can(user.role, "suppliers.void")) return { error: "Only the Owner can void a payment." };
  if (!z.uuid().safeParse(paymentId).success) return { error: "Payment not found." };

  const reason = String(formData.get("reason") ?? "").trim();
  if (reason.length < 3) return { error: "Please write a reason (at least 3 letters)." };
  if (reason.length > 300) return { error: "The reason is too long (300 letters maximum)." };

  const result = await prisma.supplierPayment.updateMany({
    where: { id: paymentId, factoryId: user.factoryId, voidedAt: null },
    data: { voidedAt: new Date(), voidedById: user.id, voidReason: reason },
  });
  if (result.count === 0) return { error: "Payment not found or already voided." };

  refresh();
  return { ok: true };
}

export async function createSupplierBill(
  supplierId: string,
  _previous: SupplierBillFormState,
  formData: FormData
): Promise<SupplierBillFormState> {
  const user = await getCurrentUser();
  if (!user) return { message: SESSION_ENDED };
  if (!can(user.role, "suppliers.bill")) {
    return { message: "You do not have permission to add bills." };
  }
  if (!z.uuid().safeParse(supplierId).success) return { message: "Supplier not found." };

  const values = Object.fromEntries(
    supplierBillFieldNames.map((field) => [field, String(formData.get(field) ?? "")])
  );
  const parsed = parseSupplierBill(values);
  if (!parsed.data) return { errors: parsed.errors, values };
  const d = parsed.data;

  const submissionKey = String(formData.get("submissionKey") ?? "");
  if (!z.uuid().safeParse(submissionKey).success) return { message: RELOAD, values };

  type Outcome = SupplierBillFormState & { saved?: boolean };
  let outcome: Outcome;

  try {
    outcome = await prisma.$transaction(async (tx): Promise<Outcome> => {
      const locked = await tx.supplier.updateMany({
        where: { id: supplierId, factoryId: user.factoryId },
        data: { updatedAt: new Date() },
      });
      if (locked.count === 0) return { message: "Supplier not found." };

      const category = await tx.expenseCategory.findFirst({
        where: { id: d.categoryId, factoryId: user.factoryId, archivedAt: null },
        select: { id: true },
      });
      if (!category) return { errors: { categoryId: "Category not found" } };

      const already = await tx.expense.findUnique({
        where: { submissionKey },
        select: { factoryId: true },
      });
      if (already) {
        return already.factoryId === user.factoryId ? { saved: true } : { message: RELOAD };
      }

      // A bill is saved as an expense that is "on account": it is a cost, but not yet paid.
      await tx.expense.create({
        data: {
          factoryId: user.factoryId,
          categoryId: category.id,
          amount: Number(d.amount).toFixed(2),
          expenseDate: toDateOnly(d.billDate),
          description: d.description,
          method: "OTHER",
          notes: d.notes || null,
          supplierId,
          onAccount: true,
          submissionKey,
          createdById: user.id,
        },
      });

      return { saved: true };
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    outcome = { saved: true };
  }

  if (!outcome.saved) return { errors: outcome.errors, message: outcome.message, values };

  refresh(supplierId);
  redirect(`/suppliers/${supplierId}`);
}

export async function voidSupplierBill(
  expenseId: string,
  _previous: SimpleState,
  formData: FormData
): Promise<SimpleState> {
  const user = await getCurrentUser();
  if (!user) return { error: SESSION_ENDED };
  if (!can(user.role, "suppliers.void")) return { error: "Only the Owner can void a bill." };
  if (!z.uuid().safeParse(expenseId).success) return { error: "Bill not found." };

  const reason = String(formData.get("reason") ?? "").trim();
  if (reason.length < 3) return { error: "Please write a reason (at least 3 letters)." };
  if (reason.length > 300) return { error: "The reason is too long (300 letters maximum)." };

  const result = await prisma.expense.updateMany({
    where: { id: expenseId, factoryId: user.factoryId, onAccount: true, voidedAt: null },
    data: { voidedAt: new Date(), voidedById: user.id, voidReason: reason },
  });
  if (result.count === 0) return { error: "Bill not found or already voided." };

  refresh();
  return { ok: true };
}
