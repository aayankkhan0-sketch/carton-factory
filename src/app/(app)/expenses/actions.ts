"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { toDateOnly } from "@/lib/dates";
import type { SimpleState } from "@/lib/orders";
import {
  parseExpenseForm,
  expenseFieldNames,
  type ExpenseFormState,
} from "@/validations/expense";

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: unknown }).code === "P2002"
  );
}

function refresh() {
  revalidatePath("/expenses");
}

export async function createExpense(
  _previous: ExpenseFormState,
  formData: FormData
): Promise<ExpenseFormState> {
  const user = await getCurrentUser();
  if (!user) return { message: "Your session has ended. Please log in again." };
  if (!can(user.role, "expenses.create")) {
    return { message: "You do not have permission to record expenses." };
  }

  const values = Object.fromEntries(
    expenseFieldNames.map((field) => [field, String(formData.get(field) ?? "")])
  );

  const parsed = parseExpenseForm(values);
  if (!parsed.data) return { errors: parsed.errors, values };
  const d = parsed.data;

  const submissionKey = String(formData.get("submissionKey") ?? "");
  if (!z.uuid().safeParse(submissionKey).success) {
    return { message: "Something went wrong. Please reload the page and try again.", values };
  }

  let outcome: ExpenseFormState & { saved?: boolean };

  try {
    outcome = await prisma.$transaction(
      async (tx): Promise<ExpenseFormState & { saved?: boolean }> => {
        const category = await tx.expenseCategory.findFirst({
          where: { id: d.categoryId, factoryId: user.factoryId, archivedAt: null },
          select: { id: true },
        });
        if (!category) return { errors: { categoryId: "Category not found" } };

        // Double-click protection: this exact form was already saved.
        const already = await tx.expense.findUnique({
          where: { submissionKey },
          select: { factoryId: true },
        });
        if (already) {
          if (already.factoryId !== user.factoryId) {
            return { message: "Something went wrong. Please reload the page and try again." };
          }
          return { saved: true };
        }

        await tx.expense.create({
          data: {
            factoryId: user.factoryId,
            categoryId: category.id,
            amount: Number(d.amount).toFixed(2),
            expenseDate: toDateOnly(d.expenseDate),
            description: d.description,
            method: d.method,
            notes: d.notes || null,
            submissionKey,
            createdById: user.id,
          },
        });

        return { saved: true };
      }
    );
  } catch (error) {
    // Two clicks at the same instant: the second one hits the unique key and is treated as saved.
    if (isUniqueViolation(error)) {
      outcome = { saved: true };
    } else {
      throw error;
    }
  }

  if (!outcome.saved) {
    return { errors: outcome.errors, message: outcome.message, values };
  }

  refresh();
  redirect("/expenses");
}

export async function voidExpense(
  expenseId: string,
  _previous: SimpleState,
  formData: FormData
): Promise<SimpleState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Your session has ended. Please log in again." };
  if (!can(user.role, "expenses.void")) return { error: "Only the Owner can void an expense." };
  if (!z.uuid().safeParse(expenseId).success) return { error: "Expense not found." };

  const reason = String(formData.get("reason") ?? "").trim();
  if (reason.length < 3) return { error: "Please write a reason (at least 3 letters)." };
  if (reason.length > 300) return { error: "The reason is too long (300 letters maximum)." };

  const result = await prisma.expense.updateMany({
    where: { id: expenseId, factoryId: user.factoryId, voidedAt: null },
    data: { voidedAt: new Date(), voidedById: user.id, voidReason: reason },
  });
  if (result.count === 0) return { error: "Expense not found or already voided." };

  refresh();
  return { ok: true };
}

