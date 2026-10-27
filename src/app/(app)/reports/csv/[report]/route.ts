import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { toCsv, money } from "@/lib/csv";
import { formatOrderNumber, STATUS_LABELS } from "@/lib/orders";
import { METHOD_LABELS } from "@/lib/payments";
import { formatQty } from "@/lib/inventory";
import {
  resolveRange,
  getSalesRows,
  getOrderRows,
  getActiveProduction,
  getCompleted,
  getProfitRows,
} from "@/lib/reports";
import {
  getPaymentRows,
  getOutstanding,
  getExpenseEntries,
  getInventoryReport,
  getMoneyFlow,
} from "@/lib/reports-money";

const STATUS_TEXT = { OUT: "Out of stock", LOW: "Low stock", OK: "In stock" } as const;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ report: string }> }
) {
  const { report } = await params;

  const user = await getCurrentUser();
  if (!user) return new Response("Please log in.", { status: 401 });
  if (!can(user.role, "finance.view")) return new Response("Not allowed.", { status: 403 });

  const url = new URL(request.url);
  const range = resolveRange({
    range: url.searchParams.get("range") ?? undefined,
    from: url.searchParams.get("from") ?? undefined,
    to: url.searchParams.get("to") ?? undefined,
  });

  let rows: (string | number)[][];

  if (report === "sales") {
    const { rows: data } = await getSalesRows(user.factoryId, range);
    rows = [
      ["Order No", "Order date", "Customer", "Boxes", "Order total (Rs)"],
      ...data.map((r) => [
        formatOrderNumber(r.orderNumber),
        r.orderDate,
        r.customer,
        r.boxes,
        money(r.totalCents),
      ]),
    ];
  } else if (report === "orders") {
    const { rows: data } = await getOrderRows(user.factoryId, range);
    rows = [
      ["Order No", "Order date", "Customer", "Status", "Priority", "Delivery date", "Boxes", "Order total (Rs)"],
      ...data.map((r) => [
        formatOrderNumber(r.orderNumber),
        r.orderDate,
        r.customer,
        STATUS_LABELS[r.status],
        r.priority === "URGENT" ? "Urgent" : "Normal",
        r.deliveryDate,
        r.boxes,
        money(r.totalCents),
      ]),
    ];
  } else if (report === "production") {
    const active = await getActiveProduction(user.factoryId);
    const completed = await getCompleted(user.factoryId, range);
    rows = [
      [
        "Section",
        "Order No",
        "Customer",
        "Stage",
        "Priority",
        "Order date",
        "Delivery date",
        "Completed on",
        "Boxes",
        "Days overdue",
        "Days to complete",
      ],
      ...active.map((r) => [
        "In production now",
        formatOrderNumber(r.orderNumber),
        r.customer,
        STATUS_LABELS[r.status],
        r.priority === "URGENT" ? "Urgent" : "Normal",
        r.orderDate,
        r.deliveryDate,
        "",
        r.boxes,
        r.daysOverdue,
        "",
      ]),
      ...completed.map((r) => [
        "Completed in period",
        formatOrderNumber(r.orderNumber),
        r.customer,
        "Delivered",
        "",
        r.orderDate,
        "",
        r.completedOn,
        r.boxes,
        "",
        r.daysToComplete,
      ]),
    ];
  } else if (report === "profit") {
    const { rows: data } = await getProfitRows(user.factoryId, range);
    rows = [
      [
        "Order No",
        "Order date",
        "Customer",
        "Selling total (Rs)",
        "Total cost (Rs)",
        "Profit (Rs)",
        "Profit % on cost",
        "Costing",
      ],
      ...data.map((r) => [
        formatOrderNumber(r.orderNumber),
        r.orderDate,
        r.customer,
        money(r.sellingCents),
        r.costCents === null ? "" : money(r.costCents),
        r.profitCents === null ? "" : money(r.profitCents),
        r.percentOnCost === null ? "" : Number(r.percentOnCost.toFixed(1)),
        r.costCents === null ? "No costing" : "Costed",
      ]),
    ];
  } else if (report === "payments") {
    const { rows: data } = await getPaymentRows(user.factoryId, range);
    rows = [
      ["Date", "Customer", "Order No", "Method", "Reference", "Amount (Rs)", "Notes"],
      ...data.map((r) => [
        r.date,
        r.customer,
        r.orderNumber ? formatOrderNumber(r.orderNumber) : "Advance / on account",
        METHOD_LABELS[r.method],
        r.referenceNo ?? "",
        money(r.amountCents),
        r.notes ?? "",
      ]),
    ];
  } else if (report === "outstanding") {
    const data = await getOutstanding(user.factoryId);
    rows = [
      ["Customer", "Company", "Phone", "WhatsApp", "Total sales (Rs)", "Total paid (Rs)", "Outstanding (Rs)"],
      ...data.map((r) => [
        r.name,
        r.companyName ?? "",
        r.phone ?? "",
        r.whatsapp ?? "",
        money(r.salesCents),
        money(r.paidCents),
        money(r.outstandingCents),
      ]),
    ];
  } else if (report === "expenses") {
    const { entries } = await getExpenseEntries(user.factoryId, range);
    rows = [
      ["Date", "Type", "Category", "Description", "Method", "Details", "Amount (Rs)"],
      ...entries.map((e) => [
        e.date,
        e.kind === "purchase" ? "Raw material purchase" : "Expense",
        e.category,
        e.description,
        e.method,
        e.detail,
        money(e.amountCents),
      ]),
    ];
  } else if (report === "inventory") {
    const data = await getInventoryReport(user.factoryId, range);
    rows = [
      [
        "Item",
        "Category",
        "Unit",
        "Current stock",
        "Minimum stock",
        "Status",
        "Stock In (period)",
        "Stock Out (period)",
        "Adjustments (period)",
        "Purchases (Rs)",
      ],
      ...data.map((r) => [
        r.name,
        r.category,
        r.unit,
        Number(r.currentQty.toFixed(2)),
        Number(r.minQty.toFixed(2)),
        STATUS_TEXT[r.status],
        Number(r.inQty.toFixed(2)),
        Number(r.outQty.toFixed(2)),
        Number(r.adjustQty.toFixed(2)),
        money(r.purchaseCents),
      ]),
    ];
    void formatQty;
  } else if (report === "money") {
    // One row per day, so Excel can summarize it any way you like.
    const flow = await getMoneyFlow(user.factoryId, range, "day");
    rows = [
      ["Date", "Money in (Rs)", "Money out (Rs)", "Net (Rs)"],
      ...flow.periods.map((p) => [p.key, money(p.inCents), money(p.outCents), money(p.netCents)]),
    ];
  } else {
    return new Response("Report not found.", { status: 404 });
  }

  return new Response(toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${report}_${range.from}_to_${range.to}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
