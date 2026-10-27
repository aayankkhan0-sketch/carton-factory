import Link from "next/link";

const reports = [
  {
    href: "/reports/sales",
    title: "Sales",
    text: "What you sold by day, week or month, and who bought the most.",
  },
  {
    href: "/reports/orders",
    title: "Orders",
    text: "How many orders are pending, in production, delivered or cancelled.",
  },
  {
    href: "/reports/production",
    title: "Production",
    text: "Orders in each stage right now, overdue orders, and how fast orders are completed.",
  },
  {
    href: "/reports/profit",
    title: "Profit",
    text: "What each order earned after its materials and other costs.",
  },
  {
    href: "/reports/payments",
    title: "Payments",
    text: "Money received by method and by day, plus who still owes you money.",
  },
  {
    href: "/reports/expenses",
    title: "Expenses",
    text: "Where the money went: expenses by category, including raw material purchases.",
  },
  {
    href: "/reports/inventory",
    title: "Inventory",
    text: "Current stock, what came in and went out, purchases, and low stock.",
  },
  {
    href: "/reports/money",
    title: "Money In vs Out",
    text: "Payments received against money spent, with the difference.",
  },
];

export default function ReportsPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Reports</h1>
      <div className="grid gap-3 sm:grid-cols-2">
        {reports.map((report) => (
          <Link
            key={report.href}
            href={report.href}
            className="rounded-xl border bg-white p-5 hover:border-blue-600"
          >
            <p className="text-lg font-bold">{report.title}</p>
            <p className="mt-1 text-gray-600">{report.text}</p>
          </Link>
        ))}
      </div>
      <p className="text-sm text-gray-500">
        Every report can be downloaded as a CSV file (opens in Excel) or printed / saved as a PDF.
      </p>
    </div>
  );
}
