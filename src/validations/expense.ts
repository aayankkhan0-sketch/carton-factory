import { z } from "zod";
import { isPaymentMethod, type PaymentMethodValue } from "@/lib/payments";
import { todayInKarachi } from "@/lib/dates";

// Raw material spending comes from Stock In costs, so this name cannot be used.
export const RESERVED_CATEGORY_NAME = "Raw Materials";

export const expenseFieldNames = [
  "categoryId",
  "amount",
  "expenseDate",
  "description",
  "method",
  "notes",
] as const;

export type ExpenseFieldName = (typeof expenseFieldNames)[number];

export type ExpenseFormState = {
  errors?: Partial<Record<ExpenseFieldName, string>>;
  values?: Partial<Record<ExpenseFieldName, string>>;
  message?: string;
};

export type CategoryFormState = { error?: string; ok?: boolean; value?: string };

export type ParsedExpense = {
  categoryId: string;
  amount: string;
  expenseDate: string;
  description: string;
  method: PaymentMethodValue;
  notes: string;
};

function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function parseExpenseForm(raw: Record<string, string>): {
  errors: Partial<Record<ExpenseFieldName, string>>;
  data: ParsedExpense | null;
} {
  const errors: Partial<Record<ExpenseFieldName, string>> = {};

  const categoryId = (raw.categoryId ?? "").trim();
  if (!z.uuid().safeParse(categoryId).success) errors.categoryId = "Choose a category";

  const amount = (raw.amount ?? "").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(amount)) {
    errors.amount = "Amount must be a number (up to 2 decimals)";
  } else if (Number(amount) <= 0) {
    errors.amount = "Amount must be above 0";
  } else if (Number(amount) > 1_000_000_000) {
    errors.amount = "Amount is too large";
  }

  const expenseDate = (raw.expenseDate ?? "").trim();
  if (!isRealDate(expenseDate)) {
    errors.expenseDate = "Choose a valid date";
  } else if (expenseDate > todayInKarachi()) {
    errors.expenseDate = "The date cannot be in the future";
  }

  const description = (raw.description ?? "").trim();
  if (description.length < 1) {
    errors.description = "Please write what this expense was for";
  } else if (description.length > 200) {
    errors.description = "Description is too long (200 letters maximum)";
  }

  const method = (raw.method ?? "").trim();
  if (!isPaymentMethod(method)) errors.method = "Choose a payment method";

  const notes = (raw.notes ?? "").trim();
  if (notes.length > 300) errors.notes = "Notes are too long (300 letters maximum)";

  if (Object.keys(errors).length > 0 || !isPaymentMethod(method)) {
    return { errors, data: null };
  }

  return {
    errors,
    data: { categoryId, amount, expenseDate, description, method, notes },
  };
}

export function parseCategoryName(raw: string): { name?: string; error?: string } {
  const name = raw.trim().replace(/\s+/g, " ");
  if (name.length < 2) return { error: "Category name must be at least 2 letters." };
  if (name.length > 50) return { error: "Category name is too long (50 letters maximum)." };
  if (name.toLowerCase() === RESERVED_CATEGORY_NAME.toLowerCase()) {
    return {
      error:
        "Raw Materials is counted automatically from Stock In costs in Inventory, so it cannot be added here.",
    };
  }
  return { name };
}

