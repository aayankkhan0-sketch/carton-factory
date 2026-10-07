import { formatPKR } from "@/lib/money";
import { StatusBadge } from "@/components/status-badge";

// SAMPLE DATA ONLY. We replace this with real database data later.
const stats = [
  { label: "Total Orders", value: "128" },
  { label: "Pending Orders", value: "14" },
  { label: "In Production", value: "9" },
  { label: "Completed Orders", value: "105" },
  { label: "Today's Sales", value: formatPKR(210000) },
  { label: "Today's Payments", value: formatPKR(150000) },
  { label: "Total Receivables", value: formatPKR(1250000) },
  { label: "Today's Expenses", value: formatPKR(38500) },
  { label: "Low Stock Items", value: "3" },
];

const recentOrders = [
  { no: "ORD-0128", customer: "ABC Foods", quantity: 5000, status: "Printing", delivery: "8 October" },
  { no: "ORD-0127", customer: "Star Garments", quantity: 1200, status: "Cutting", delivery: "10 October" },
  { no: "ORD-0126", customer: "Noor Traders", quantity: 3000, status: "Ready", delivery: "7 October" },
  { no: "ORD-0125", customer: "Al-Madina Sweets", quantity: 800, status: "Pending", delivery: "12 October" },
];

const queue = [
  { no: "ORD-0126", customer: "Noor Traders", stage: "Ready", urgent: true },
  { no: "ORD-0128", customer: "ABC Foods", stage: "Printing", urgent: true },
  { no: "ORD-0124", customer: "Fresh Dairy", stage: "Pasting", urgent: false },
  { no: "ORD-0127", customer: "Star Garments", stage: "Cutting", urgent: false },
];

const lowStock = [
  { name: "Kraft Paper", current: 120, min: 300, unit: "KG" },
  { name: "Printing Ink", current: 8, min: 20, unit: "Litres" },
  { name: "Glue", current: 15, min: 25, unit: "KG" },
];

export default function DashboardPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-sm text-gray-500">Sample numbers for now. Real data comes later.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border bg-white p-4">
            <p className="text-sm text-gray-500">{s.label}</p>
            <p className="mt-1 text-xl font-bold md:text-2xl">{s.value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border bg-white p-4">
          <h2 className="mb-3 text-lg font-bold">Recent Orders</h2>
          <div className="space-y-3">
            {recentOrders.map((o) => (
              <div key={o.no} className="flex items-start justify-between gap-3 border-b pb-3 last:border-0 last:pb-0">
                <div>
                  <p className="font-semibold">{o.customer}</p>
                  <p className="text-sm text-gray-500">
                    {o.no} · {o.quantity.toLocaleString("en-US")} boxes
                  </p>
                  <p className="text-sm text-gray-500">Delivery: {o.delivery}</p>
                </div>
                <StatusBadge status={o.status} />
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border bg-white p-4">
          <h2 className="mb-3 text-lg font-bold">Production Queue</h2>
          <div className="space-y-3">
            {queue.map((q) => (
              <div key={q.no} className="flex items-center justify-between gap-3 border-b pb-3 last:border-0 last:pb-0">
                <div>
                  <p className="font-semibold">{q.customer}</p>
                  <p className="text-sm text-gray-500">{q.no}</p>
                </div>
                <div className="flex items-center gap-2">
                  {q.urgent && (
                    <span className="rounded-full bg-red-600 px-2 py-1 text-xs font-bold text-white">
                      URGENT
                    </span>
                  )}
                  <StatusBadge status={q.stage} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="rounded-xl border border-red-200 bg-red-50 p-4">
        <h2 className="mb-3 text-lg font-bold text-red-800">Low Stock</h2>
        <div className="space-y-2">
          {lowStock.map((i) => (
            <div key={i.name} className="flex justify-between text-base">
              <span className="font-medium">{i.name}</span>
              <span>
                {i.current} {i.unit} <span className="text-gray-500">(minimum {i.min})</span>
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
