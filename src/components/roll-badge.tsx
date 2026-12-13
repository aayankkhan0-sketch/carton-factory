import { ROLL_STATUS_LABELS, type RollStatus } from "@/lib/rolls";

const styles: Record<RollStatus, string> = {
  IN_STOCK: "bg-green-100 text-green-800",
  PARTLY_USED: "bg-orange-100 text-orange-800",
  USED_UP: "bg-gray-200 text-gray-700",
  VOIDED: "bg-red-100 text-red-800",
};

export function RollBadge({ status }: { status: RollStatus }) {
  return (
    <span
      className={`inline-block whitespace-nowrap rounded-full px-3 py-1 text-sm font-medium ${styles[status]}`}
    >
      {ROLL_STATUS_LABELS[status]}
    </span>
  );
}
