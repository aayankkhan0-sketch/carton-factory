const styles: Record<string, string> = {
  Pending: "bg-gray-100 text-gray-700",
  Cutting: "bg-yellow-100 text-yellow-800",
  Printing: "bg-blue-100 text-blue-800",
  Pasting: "bg-purple-100 text-purple-800",
  "Quality Check": "bg-orange-100 text-orange-800",
  Ready: "bg-green-100 text-green-800",
  "Partially Delivered": "bg-teal-100 text-teal-800",
  Delivered: "bg-emerald-100 text-emerald-800",
  Cancelled: "bg-red-100 text-red-800",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-block rounded-full px-3 py-1 text-sm font-medium ${
        styles[status] ?? "bg-gray-100 text-gray-700"
      }`}
    >
      {status}
    </span>
  );
}

