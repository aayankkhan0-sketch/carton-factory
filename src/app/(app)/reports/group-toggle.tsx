import Link from "next/link";
import { rangeQuery, type DateRange, type SalesGroup } from "@/lib/reports";

const GROUPS: { value: SalesGroup; label: string }[] = [
  { value: "day", label: "By day" },
  { value: "week", label: "By week" },
  { value: "month", label: "By month" },
];

export function GroupToggle({
  basePath,
  range,
  by,
}: {
  basePath: string;
  range: DateRange;
  by: SalesGroup;
}) {
  return (
    <div className="no-print flex gap-2">
      {GROUPS.map((g) => (
        <Link
          key={g.value}
          href={`${basePath}?${rangeQuery(range, { by: g.value })}`}
          className={`rounded-full border px-3 py-1 text-sm font-medium ${
            by === g.value ? "border-blue-600 bg-blue-600 text-white" : "hover:bg-gray-100"
          }`}
        >
          {g.label}
        </Link>
      ))}
    </div>
  );
}
