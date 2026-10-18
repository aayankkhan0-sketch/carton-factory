export const PAYMENT_METHODS = ["CASH", "BANK_TRANSFER", "CHEQUE", "OTHER"] as const;

export type PaymentMethodValue = (typeof PAYMENT_METHODS)[number];

export const METHOD_LABELS: Record<PaymentMethodValue, string> = {
  CASH: "Cash",
  BANK_TRANSFER: "Bank Transfer",
  CHEQUE: "Cheque",
  OTHER: "Other",
};

export function isPaymentMethod(value: string): value is PaymentMethodValue {
  return (PAYMENT_METHODS as readonly string[]).includes(value);
}

export function referenceRequired(method: string): boolean {
  return method === "BANK_TRANSFER" || method === "CHEQUE";
}

export function referenceLabel(method: string): string {
  if (method === "BANK_TRANSFER") return "Bank reference / transaction ID *";
  if (method === "CHEQUE") return "Cheque number *";
  return "Reference number (optional)";
}

