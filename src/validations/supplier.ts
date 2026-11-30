import { z } from "zod";
import { isSupplierType, type SupplierTypeValue } from "@/lib/supplier-types";
import { isPaymentMethod, referenceRequired, type PaymentMethodValue } from "@/lib/payments";
import { todayInKarachi } from "@/lib/dates";

function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function checkAmount(raw: string): string | null {
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) return "Amount must be a number (up to 2 decimals)";
  if (Number(raw) <= 0) return "Amount must be above 0";
  if (Number(raw) > 1_000_000_000) return "Amount is too large";
  return null;
}

function checkPastDate(raw: string): string | null {
  if (!isRealDate(raw)) return "Choose a valid date";
  if (raw > todayInKarachi()) return "The date cannot be in the future";
  return null;
}

// ---------- Supplier details ----------

export const supplierFieldNames = ["name", "type", "phone", "whatsapp", "address", "notes"] as const;
export type SupplierFieldName = (typeof supplierFieldNames)[number];

export type SupplierFormState = {
  errors?: Partial<Record<SupplierFieldName, string>>;
  values?: Partial<Record<SupplierFieldName, string>>;
  message?: string;
};

export function parseSupplierForm(raw: Record<string, string>): {
  errors: Partial<Record<SupplierFieldName, string>>;
  data: {
    name: string;
    type: SupplierTypeValue;
    phone: string;
    whatsapp: string;
    address: string;
    notes: string;
  } | null;
} {
  const errors: Partial<Record<SupplierFieldName, string>> = {};

  const name = (raw.name ?? "").trim().replace(/\s+/g, " ");
  if (name.length < 2) errors.name = "Supplier name must be at least 2 letters";
  else if (name.length > 100) errors.name = "Name is too long (100 letters maximum)";

  const type = (raw.type ?? "").trim();
  if (!isSupplierType(type)) errors.type = "Choose a type";

  const phone = (raw.phone ?? "").trim();
  if (phone !== "" && !/^[0-9+\-\s()]{7,20}$/.test(phone)) {
    errors.phone = "Enter a valid phone number (numbers, +, - and spaces only)";
  }
  const whatsapp = (raw.whatsapp ?? "").trim();
  if (whatsapp !== "" && !/^[0-9+\-\s()]{7,20}$/.test(whatsapp)) {
    errors.whatsapp = "Enter a valid WhatsApp number (numbers, +, - and spaces only)";
  }

  const address = (raw.address ?? "").trim();
  if (address.length > 300) errors.address = "Address is too long (300 letters maximum)";

  const notes = (raw.notes ?? "").trim();
  if (notes.length > 1000) errors.notes = "Notes are too long (1000 letters maximum)";

  if (Object.keys(errors).length > 0 || !isSupplierType(type)) return { errors, data: null };
  return { errors, data: { name, type, phone, whatsapp, address, notes } };
}

// ---------- Payments to a supplier ----------

export const supplierPaymentFieldNames = [
  "amount",
  "paymentDate",
  "method",
  "referenceNo",
  "notes",
] as const;
export type SupplierPaymentFieldName = (typeof supplierPaymentFieldNames)[number];

export type SupplierPaymentFormState = {
  errors?: Partial<Record<SupplierPaymentFieldName, string>>;
  values?: Partial<Record<SupplierPaymentFieldName, string>>;
  message?: string;
};

export function parseSupplierPayment(raw: Record<string, string>): {
  errors: Partial<Record<SupplierPaymentFieldName, string>>;
  data: {
    amount: string;
    paymentDate: string;
    method: PaymentMethodValue;
    referenceNo: string;
    notes: string;
  } | null;
} {
  const errors: Partial<Record<SupplierPaymentFieldName, string>> = {};

  const amount = (raw.amount ?? "").trim();
  const amountProblem = checkAmount(amount);
  if (amountProblem) errors.amount = amountProblem;

  const paymentDate = (raw.paymentDate ?? "").trim();
  const dateProblem = checkPastDate(paymentDate);
  if (dateProblem) errors.paymentDate = dateProblem;

  const method = (raw.method ?? "").trim();
  if (!isPaymentMethod(method)) errors.method = "Choose a payment method";

  const referenceNo = (raw.referenceNo ?? "").trim();
  if (referenceNo.length > 60) {
    errors.referenceNo = "Reference number is too long";
  } else if (isPaymentMethod(method) && referenceRequired(method) && referenceNo === "") {
    errors.referenceNo =
      method === "CHEQUE" ? "Enter the cheque number" : "Enter the bank reference / transaction ID";
  }

  const notes = (raw.notes ?? "").trim();
  if (notes.length > 300) errors.notes = "Notes are too long (300 letters maximum)";

  if (Object.keys(errors).length > 0 || !isPaymentMethod(method)) return { errors, data: null };
  return { errors, data: { amount, paymentDate, method, referenceNo, notes } };
}

// ---------- Bills added by hand ----------

export const supplierBillFieldNames = [
  "categoryId",
  "amount",
  "billDate",
  "description",
  "notes",
] as const;
export type SupplierBillFieldName = (typeof supplierBillFieldNames)[number];

export type SupplierBillFormState = {
  errors?: Partial<Record<SupplierBillFieldName, string>>;
  values?: Partial<Record<SupplierBillFieldName, string>>;
  message?: string;
};

export function parseSupplierBill(raw: Record<string, string>): {
  errors: Partial<Record<SupplierBillFieldName, string>>;
  data: {
    categoryId: string;
    amount: string;
    billDate: string;
    description: string;
    notes: string;
  } | null;
} {
  const errors: Partial<Record<SupplierBillFieldName, string>> = {};

  const categoryId = (raw.categoryId ?? "").trim();
  if (!z.uuid().safeParse(categoryId).success) errors.categoryId = "Choose a category";

  const amount = (raw.amount ?? "").trim();
  const amountProblem = checkAmount(amount);
  if (amountProblem) errors.amount = amountProblem;

  const billDate = (raw.billDate ?? "").trim();
  const dateProblem = checkPastDate(billDate);
  if (dateProblem) errors.billDate = dateProblem;

  const description = (raw.description ?? "").trim();
  if (description.length < 1) errors.description = "Please write what this bill is for";
  else if (description.length > 200) errors.description = "Description is too long (200 letters maximum)";

  const notes = (raw.notes ?? "").trim();
  if (notes.length > 300) errors.notes = "Notes are too long (300 letters maximum)";

  if (Object.keys(errors).length > 0) return { errors, data: null };
  return { errors, data: { categoryId, amount, billDate, description, notes } };
}
