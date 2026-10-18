"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { toDateOnly } from "@/lib/dates";
import { formatCents, lineTotalCents, toCents } from "@/lib/money";
import { METHOD_LABELS } from "@/lib/payments";
import type { SimpleState } from "@/lib/orders";
import {
  parsePaymentForm,
  paymentFieldNames,
  type PaymentFormState,
} from "@/validations/payment";

function refresh() {
  revalidatePath("/payments");
  revalidatePath("/customers");
  revalidatePath("/orders");
}

export async function createPayment(
  _previous: PaymentFormState,
  formData: FormData
): Promise<PaymentFormState> {
  const user = await getCurrentUser();
  if (!user) return { message: "Your session has ended. Please log in again." };
  if (!can(user.role, "payments.create")) {
    return { message: "You do not have permission to record payments." };
  }

  const values = Object.fromEntries(
    paymentFieldNames.map((field) => [field, String(formData.get(field) ?? "")])
  );

  const parsed = parsePaymentForm(values);
  if (!parsed.data) return { errors: parsed.errors, values };
  const d = parsed.data;

  const submissionKey = String(formData.get("submissionKey") ?? "");
  if (!z.uuid().safeParse(submissionKey).success) {
    return { message: "Something went wrong. Please reload the page and try again.", values };
  }

  const amountCents = toCents(d.amount);

  const outcome = await prisma.$transaction(
    async (tx): Promise<PaymentFormState & { saved?: boolean }> => {
      // Lock this customer. Two people saving at the same moment wait here one after the other.
      const lockedCustomer = await tx.customer.updateMany({
        where: { id: d.customerId, factoryId: user.factoryId },
        data: { updatedAt: new Date() },
      });
      if (lockedCustomer.count === 0) return { errors: { customerId: "Customer not found" } };

      // Double-click protection: this exact form was already saved.
      const already = await tx.payment.findUnique({
        where: { submissionKey },
        select: { factoryId: true },
      });
      if (already) {
        if (already.factoryId !== user.factoryId) {
          return { message: "Something went wrong. Please reload the page and try again." };
        }
        return { saved: true };
      }

      if (d.orderId) {
        const lockedOrder = await tx.order.updateMany({
          where: { id: d.orderId, factoryId: user.factoryId, customerId: d.customerId },
          data: { updatedAt: new Date() },
        });
        if (lockedOrder.count === 0) {
          return { errors: { orderId: "Order not found for this customer" } };
        }

        const order = await tx.order.findFirst({
          where: { id: d.orderId, factoryId: user.factoryId },
          select: { status: true, items: { select: { quantity: true, rate: true } } },
        });
        if (!order || order.status === "CANCELLED") {
          return { errors: { orderId: "This order is cancelled" } };
        }

        const totalCents = order.items.reduce(
          (s, i) => s + lineTotalCents(i.quantity, i.rate),
          0
        );
        const paidAggregate = await tx.payment.aggregate({
          where: { orderId: d.orderId, factoryId: user.factoryId, voidedAt: null },
          _sum: { amount: true },
        });
        const paidCents = toCents(paidAggregate._sum.amount?.toString() ?? "0");
        const balance = totalCents - paidCents;

        if (balance <= 0) return { errors: { orderId: "This order is already fully paid" } };
        if (amountCents > balance) {
          return {
            errors: {
              amount: `This is more than the order balance of ${formatCents(balance)}.`,
            },
          };
        }
      }

      if (d.referenceNo) {
        const duplicate = await tx.payment.findFirst({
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

      await tx.payment.create({
        data: {
          factoryId: user.factoryId,
          customerId: d.customerId,
          orderId: d.orderId || null,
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
    }
  );

  if (!outcome.saved) {
    return { errors: outcome.errors, message: outcome.message, values };
  }

  refresh();
  redirect("/payments");
}

export async function voidPayment(
  paymentId: string,
  _previous: SimpleState,
  formData: FormData
): Promise<SimpleState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Your session has ended. Please log in again." };
  if (!can(user.role, "payments.void")) return { error: "Only the Owner can void a payment." };
  if (!z.uuid().safeParse(paymentId).success) return { error: "Payment not found." };

  const reason = String(formData.get("reason") ?? "").trim();
  if (reason.length < 3) return { error: "Please write a reason (at least 3 letters)." };
  if (reason.length > 300) return { error: "The reason is too long (300 letters maximum)." };

  const result = await prisma.payment.updateMany({
    where: { id: paymentId, factoryId: user.factoryId, voidedAt: null },
    data: { voidedAt: new Date(), voidedById: user.id, voidReason: reason },
  });
  if (result.count === 0) return { error: "Payment not found or already voided." };

  refresh();
  return { ok: true };
}

