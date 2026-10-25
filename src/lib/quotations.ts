export const QUOTATION_STATUSES = ["OPEN", "CONFIRMED", "DISCARDED"] as const;

export type QuotationStatusValue = (typeof QUOTATION_STATUSES)[number];

export const QUOTATION_LABELS: Record<QuotationStatusValue, string> = {
  OPEN: "Open",
  CONFIRMED: "Confirmed",
  DISCARDED: "Discarded",
};

export function formatQuoteNumber(quoteNumber: number): string {
  return "QUO-" + String(quoteNumber).padStart(4, "0");
}

