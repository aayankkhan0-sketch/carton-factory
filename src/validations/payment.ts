import { z } from "zod";
import { isPaymentMethod, referenceRequired, type PaymentMethodValue } from "@/lib/payments";
import { todayInKarachi } from "@/lib/dates";

export const paymentFieldNames = [
  "customerId",
  "orderId",
  "amount",
  "paymentDate",
  "method",
  "referenceNo",
  "notes",
] as const;

export type PaymentFieldName = (typeof paymentFieldNames)[number];

export type PaymentFormState = {
  errors?: Partial<Record<PaymentFieldName, string>>;
  values?: Partial<Record<PaymentFieldName, string>>;
  message?: string;
};

export type ParsedPayment = {
  customerId: string;
  orderId: string;
  amount: string;
  paymentDate: string;
  method: PaymentMethodValue;
  referenceNo: string;
  notes: string;
};

function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function parsePaymentForm(raw: Record<string, string>): {
  errors: Partial<Record<PaymentFieldName, string>>;
  data: ParsedPayment | null;
} {
  const errors: Partial<Record<PaymentFieldName, string>> = {};

  const customerId = (raw.customerId ?? "").trim();
  if (!z.uuid().safeParse(customerId).success) errors.customerId = "Choose a customer";

  const orderId = (raw.orderId ?? "").trim();
  if (orderId !== "" && !z.uuid().safeParse(orderId).success) {
    errors.orderId = "Choose a valid order";
  }

  const amount = (raw.amount ?? "").trim();
  if (!/^\d+(\.\d{1,2})?$/.test(amount)) {
    errors.amount = "Amount must be a number (up to 2 decimals)";
  } else if (Number(amount) <= 0) {
    errors.amount = "Amount must be above 0";
  } else if (Number(amount) > 1_000_000_000) {
    errors.amount = "Amount is too large";
  }

  const paymentDate = (raw.paymentDate ?? "").trim();
  if (!isRealDate(paymentDate)) {
    errors.paymentDate = "Choose a valid date";
  } else if (paymentDate > todayInKarachi()) {
    errors.paymentDate = "The payment date cannot be in the future";
  }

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

  if (Object.keys(errors).length > 0 || !isPaymentMethod(method)) {
    return { errors, data: null };
  }

  return {
    errors,
    data: { customerId, orderId, amount, paymentDate, method, referenceNo, notes },
  };
}

