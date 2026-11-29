import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import {
  PRESETS,
  PRESET_LABELS,
  rangeLabel,
  rangeQuery,
  MAX_ROWS,
  type DateRange,
} from "@/lib/reports";
import { PrintButton } from "./print-button";

export async function ReportHeader({
  title,
  report,
  range,
}: {
  title: string;
  report: string;
  range: DateRange;
}) {
  const user = await getCurrentUser();
  const factory = user?.factory;
  const contact = factory ? [factory.address, factory.phone].filter(Boolean).join(" · ") : "";

  return (
    <div className="space-y-3">
      <Link href="/reports" className="no-print text-sm text-gray-600 underline">
        ← Back to Reports
      </Link>
      {factory && (
        <div>
          <p className="text-lg font-bold">{factory.name}</p>
          {contact && <p className="text-sm text-gray-600">{contact}</p>}
        </div>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{title}</h1>
          <p className="text-gray-600">{rangeLabel(range)}</p>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          <a
            href={`/reports/csv/${report}?${rangeQuery(range)}`}
            className="inline-flex h-11 items-center rounded-md border px-5 text-base font-medium hover:bg-gray-100"
          >
            Download CSV
          </a>
          <PrintButton />
        </div>
      </div>
    </div>
  );
}

export function ReportFilters({
  basePath,
  range,
  extra,
}: {
  basePath: string;
  range: DateRange;
  extra?: Record<string, string>;
}) {
  const presetHref = (preset: string) =>
    `${basePath}?${new URLSearchParams({ range: preset, ...(extra ?? {}) }).toString()}`;

  const inputClass = "h-11 rounded-md border border-input bg-transparent px-3 text-base";

  return (
    <div className="no-print space-y-3 rounded-xl border bg-white p-4">
      <div className="flex gap-2 overflow-x-auto pb-1">
        {PRESETS.map((preset) => (
          <Link
            key={preset}
            href={presetHref(preset)}
            className={`whitespace-nowrap rounded-full border px-4 py-2 text-sm font-medium ${
              range.preset === preset
                ? "border-blue-600 bg-blue-600 text-white"
                : "bg-white text-gray-700 hover:bg-gray-100"
            }`}
          >
            {PRESET_LABELS[preset]}
          </Link>
        ))}
      </div>

      <form action={basePath} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="range" value="custom" />
        {Object.entries(extra ?? {}).map(([key, value]) => (
          <input key={key} type="hidden" name={key} value={value} />
        ))}
        <div>
          <label htmlFor="from" className="block text-sm text-gray-600">
            From
          </label>
          <input id="from" name="from" type="date" defaultValue={range.from} className={inputClass} />
        </div>
        <div>
          <label htmlFor="to" className="block text-sm text-gray-600">
            To
          </label>
          <input id="to" name="to" type="date" defaultValue={range.to} className={inputClass} />
        </div>
        <button
          type="submit"
          className="inline-flex h-11 items-center rounded-md bg-blue-600 px-5 text-base font-medium text-white hover:bg-blue-700"
        >
          Show
        </button>
      </form>
    </div>
  );
}

export function Stat({ label, value, tone = "" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-xl border bg-white p-4">
      <p className="text-sm text-gray-500">{label}</p>
      <p className={`mt-1 text-xl font-bold ${tone}`}>{value}</p>
    </div>
  );
}

export function CappedWarning() {
  return (
    <p className="rounded-lg bg-yellow-50 p-3 text-sm text-yellow-800">
      This period has more than {MAX_ROWS.toLocaleString("en-US")} orders, so the numbers below are
      incomplete. Please choose a shorter period.
    </p>
  );
}

export function NoPermission() {
  return (
    <p className="rounded-lg bg-red-50 p-4 text-red-700">
      You do not have permission to view reports.
    </p>
  );
}
