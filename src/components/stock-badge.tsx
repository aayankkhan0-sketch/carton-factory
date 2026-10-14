import type { StockStatus } from "@/lib/inventory";

const styles: Record<StockStatus, string> = {
  OUT: "bg-red-100 text-red-800",
  LOW: "bg-orange-100 text-orange-800",
  OK: "bg-green-100 text-green-800",
};

const labels: Record<StockStatus, string> = {
  OUT: "Out of stock",
  LOW: "Low stock",
  OK: "In stock",
};

export function StockBadge({ status }: { status: StockStatus }) {
  return (
    <span
      className={`inline-block whitespace-nowrap rounded-full px-3 py-1 text-sm font-medium ${styles[status]}`}
    >
      {labels[status]}
    </span>
  );
}

