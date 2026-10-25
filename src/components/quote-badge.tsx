import { QUOTATION_LABELS, type QuotationStatusValue } from "@/lib/quotations";

const styles: Record<QuotationStatusValue, string> = {
  OPEN: "bg-blue-100 text-blue-800",
  CONFIRMED: "bg-green-100 text-green-800",
  DISCARDED: "bg-gray-200 text-gray-700",
};

export function QuoteBadge({ status }: { status: QuotationStatusValue }) {
  return (
    <span
      className={`inline-block whitespace-nowrap rounded-full px-3 py-1 text-sm font-medium ${styles[status]}`}
    >
      {QUOTATION_LABELS[status]}
    </span>
  );
}
