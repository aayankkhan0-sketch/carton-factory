import { prisma } from "@/lib/prisma";
import { todayInKarachi, toDateOnly, dateKey, dayDiff } from "@/lib/dates";
import { lineTotalCents, toCents } from "@/lib/money";
import { materialCostCents } from "@/lib/costing";
import { FLOW_STATUSES, type OrderStatusValue } from "@/lib/orders";

export const MAX_ROWS = 5000;
export const PAGE_ROWS = 300;

// ---------- Date ranges ----------

export const PRESETS = ["today", "week", "month", "lastmonth", "year"] as const;
export type RangePreset = (typeof PRESETS)[number] | "custom";

export const PRESET_LABELS: Record<RangePreset, string> = {
  today: "Today",
  week: "This week",
  month: "This month",
  lastmonth: "Last month",
  year: "This year",
  custom: "Custom",
};

export type DateRange = { preset: RangePreset; from: string; to: string };

function validDate(value?: string | null): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value ? value : null;
}

export function addDays(date: string, days: number): string {
  const d = toDateOnly(date);
  d.setUTCDate(d.getUTCDate() + days);
  return dateKey(d);
}

// Weeks start on Monday.
export function mondayOf(date: string): string {
  const dayOfWeek = (toDateOnly(date).getUTCDay() + 6) % 7;
  return addDays(date, -dayOfWeek);
}

function monthStartOf(date: string): string {
  return date.slice(0, 8) + "01";
}

function monthEndOf(date: string): string {
  const d = toDateOnly(monthStartOf(date));
  d.setUTCMonth(d.getUTCMonth() + 1);
  d.setUTCDate(0);
  return dateKey(d);
}

export function resolveRange(input: { range?: string; from?: string; to?: string }): DateRange {
  const today = todayInKarachi();
  const requested = input.range ?? "";

  let preset: RangePreset;
  if ((PRESETS as readonly string[]).includes(requested)) {
    preset = requested as RangePreset;
  } else if (requested === "custom" || input.from || input.to) {
    preset = "custom";
  } else {
    preset = "month";
  }

  switch (preset) {
    case "today":
      return { preset, from: today, to: today };
    case "week":
      return { preset, from: mondayOf(today), to: today };
    case "lastmonth": {
      const start = monthStartOf(addDays(monthStartOf(today), -1));
      return { preset, from: start, to: monthEndOf(start) };
    }
    case "year":
      return { preset, from: today.slice(0, 4) + "-01-01", to: today };
    case "custom": {
      let from = validDate(input.from) ?? monthStartOf(today);
      let to = validDate(input.to) ?? today;
      if (from > to) [from, to] = [to, from];
      return { preset, from, to };
    }
    default:
      return { preset: "month", from: monthStartOf(today), to: today };
  }
}

function fmt(date: string, options: Intl.DateTimeFormatOptions): string {
  return toDateOnly(date).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
}

export function rangeLabel(range: DateRange): string {
  const text = (d: string) => fmt(d, { day: "numeric", month: "short", year: "numeric" });
  return range.from === range.to ? text(range.from) : `${text(range.from)} – ${text(range.to)}`;
}

export function rangeQuery(range: DateRange, extra?: Record<string, string>): string {
  return new URLSearchParams({
    range: "custom",
    from: range.from,
    to: range.to,
    ...(extra ?? {}),
  }).toString();
}

function karachiDate(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

const orderDateFilter = (range: DateRange) => ({
  gte: toDateOnly(range.from),
  lte: toDateOnly(range.to),
});

// ---------- Sales ----------

export type SalesRow = {
  orderId: string;
  orderNumber: number;
  orderDate: string;
  customerId: string;
  customer: string;
  boxes: number;
  totalCents: number;
};

export async function getSalesRows(
  factoryId: string,
  range: DateRange
): Promise<{ rows: SalesRow[]; capped: boolean }> {
  const orders = await prisma.order.findMany({
    where: { factoryId, status: { not: "CANCELLED" }, orderDate: orderDateFilter(range) },
    orderBy: [{ orderDate: "desc" }, { orderNumber: "desc" }],
    take: MAX_ROWS + 1,
    select: {
      id: true,
      orderNumber: true,
      orderDate: true,
      customerId: true,
      customer: { select: { name: true } },
      items: { select: { quantity: true, rate: true } },
    },
  });

  const rows = orders.slice(0, MAX_ROWS).map((o) => ({
    orderId: o.id,
    orderNumber: o.orderNumber,
    orderDate: dateKey(o.orderDate),
    customerId: o.customerId,
    customer: o.customer.name,
    boxes: o.items.reduce((s, i) => s + i.quantity, 0),
    totalCents: o.items.reduce((s, i) => s + lineTotalCents(i.quantity, i.rate), 0),
  }));

  return { rows, capped: orders.length > MAX_ROWS };
}

export type SalesGroup = "day" | "week" | "month";

export function isSalesGroup(value?: string): value is SalesGroup {
  return value === "day" || value === "week" || value === "month";
}

export type PeriodRow = {
  key: string;
  label: string;
  orders: number;
  boxes: number;
  totalCents: number;
};

export function groupSales(rows: SalesRow[], by: SalesGroup): PeriodRow[] {
  const map = new Map<string, PeriodRow>();

  const labelFor = (key: string): string => {
    const dayText = (d: string) => fmt(d, { day: "numeric", month: "short", year: "numeric" });
    if (by === "day") return dayText(key);
    if (by === "week") return "Week of " + dayText(key);
    return fmt(key + "-01", { month: "long", year: "numeric" });
  };

  for (const row of rows) {
    const key =
      by === "day" ? row.orderDate : by === "week" ? mondayOf(row.orderDate) : row.orderDate.slice(0, 7);
    const entry = map.get(key) ?? { key, label: labelFor(key), orders: 0, boxes: 0, totalCents: 0 };
    entry.orders += 1;
    entry.boxes += row.boxes;
    entry.totalCents += row.totalCents;
    map.set(key, entry);
  }

  return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
}

// ---------- Orders ----------

export type OrderRow = {
  orderId: string;
  orderNumber: number;
  orderDate: string;
  deliveryDate: string;
  customer: string;
  status: OrderStatusValue;
  priority: string;
  boxes: number;
  totalCents: number;
};

export async function getOrderRows(
  factoryId: string,
  range: DateRange
): Promise<{ rows: OrderRow[]; capped: boolean }> {
  const orders = await prisma.order.findMany({
    where: { factoryId, orderDate: orderDateFilter(range) },
    orderBy: [{ orderDate: "desc" }, { orderNumber: "desc" }],
    take: MAX_ROWS + 1,
    select: {
      id: true,
      orderNumber: true,
      orderDate: true,
      deliveryDate: true,
      status: true,
      priority: true,
      customer: { select: { name: true } },
      items: { select: { quantity: true, rate: true } },
    },
  });

  const rows = orders.slice(0, MAX_ROWS).map((o) => ({
    orderId: o.id,
    orderNumber: o.orderNumber,
    orderDate: dateKey(o.orderDate),
    deliveryDate: dateKey(o.deliveryDate),
    customer: o.customer.name,
    status: o.status,
    priority: o.priority,
    boxes: o.items.reduce((s, i) => s + i.quantity, 0),
    totalCents: o.items.reduce((s, i) => s + lineTotalCents(i.quantity, i.rate), 0),
  }));

  return { rows, capped: orders.length > MAX_ROWS };
}

// ---------- Production ----------

export type ActiveRow = {
  orderId: string;
  orderNumber: number;
  customer: string;
  status: OrderStatusValue;
  priority: string;
  orderDate: string;
  deliveryDate: string;
  boxes: number;
  daysOverdue: number;
};

export async function getActiveProduction(factoryId: string): Promise<ActiveRow[]> {
  const today = todayInKarachi();
  const statuses: OrderStatusValue[] = [...FLOW_STATUSES, "PARTIALLY_DELIVERED"];

  const orders = await prisma.order.findMany({
    where: { factoryId, status: { in: statuses } },
    orderBy: [{ deliveryDate: "asc" }, { orderNumber: "asc" }],
    take: MAX_ROWS,
    select: {
      id: true,
      orderNumber: true,
      status: true,
      priority: true,
      orderDate: true,
      deliveryDate: true,
      customer: { select: { name: true } },
      items: { select: { quantity: true } },
    },
  });

  return orders.map((o) => ({
    orderId: o.id,
    orderNumber: o.orderNumber,
    customer: o.customer.name,
    status: o.status,
    priority: o.priority,
    orderDate: dateKey(o.orderDate),
    deliveryDate: dateKey(o.deliveryDate),
    boxes: o.items.reduce((s, i) => s + i.quantity, 0),
    daysOverdue: Math.max(0, -dayDiff(o.deliveryDate, today)),
  }));
}

export type CompletedRow = {
  orderId: string;
  orderNumber: number;
  customer: string;
  orderDate: string;
  completedOn: string;
  boxes: number;
  daysToComplete: number;
};

export async function getCompleted(factoryId: string, range: DateRange): Promise<CompletedRow[]> {
  const start = new Date(range.from + "T00:00:00+05:00");
  const end = new Date(range.to + "T23:59:59.999+05:00");

  const orders = await prisma.order.findMany({
    where: {
      factoryId,
      status: "DELIVERED",
      records: { some: { toStatus: "DELIVERED", createdAt: { gte: start, lte: end } } },
    },
    take: MAX_ROWS,
    select: {
      id: true,
      orderNumber: true,
      orderDate: true,
      customer: { select: { name: true } },
      items: { select: { quantity: true } },
      records: {
        where: { toStatus: "DELIVERED" },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { createdAt: true },
      },
    },
  });

  const rows: CompletedRow[] = [];
  for (const o of orders) {
    const record = o.records[0];
    if (!record) continue;
    if (record.createdAt < start || record.createdAt > end) continue;

    const completedOn = karachiDate(record.createdAt);
    rows.push({
      orderId: o.id,
      orderNumber: o.orderNumber,
      customer: o.customer.name,
      orderDate: dateKey(o.orderDate),
      completedOn,
      boxes: o.items.reduce((s, i) => s + i.quantity, 0),
      daysToComplete: Math.max(
        0,
        Math.round((toDateOnly(completedOn).getTime() - o.orderDate.getTime()) / 86_400_000)
      ),
    });
  }

  return rows.sort((a, b) => b.completedOn.localeCompare(a.completedOn));
}

// ---------- Profit ----------

export type ProfitRow = {
  orderId: string;
  orderNumber: number;
  orderDate: string;
  customer: string;
  sellingCents: number;
  costCents: number | null;
  profitCents: number | null;
  percentOnCost: number | null;
};

export async function getProfitRows(
  factoryId: string,
  range: DateRange
): Promise<{ rows: ProfitRow[]; capped: boolean }> {
  const orders = await prisma.order.findMany({
    where: { factoryId, status: { not: "CANCELLED" }, orderDate: orderDateFilter(range) },
    orderBy: [{ orderDate: "desc" }, { orderNumber: "desc" }],
    take: MAX_ROWS + 1,
    select: {
      id: true,
      orderNumber: true,
      orderDate: true,
      manufacturerId: true,
      manufacturerRate: true,
      customer: { select: { name: true } },
      items: { select: { quantity: true, rate: true } },
      costLines: { select: { quantity: true, unitCost: true } },
    },
  });

  const rows = orders.slice(0, MAX_ROWS).map((o) => {
    const sellingCents = o.items.reduce((s, i) => s + lineTotalCents(i.quantity, i.rate), 0);
    const boxes = o.items.reduce((s, i) => s + i.quantity, 0);

    // Another factory makes this order: boxes × rate per box counts as a cost.
    const outsourcedCents =
      o.manufacturerId && o.manufacturerRate ? boxes * toCents(o.manufacturerRate.toString()) : 0;

    const lineCostCents = o.costLines.reduce(
      (s, l) => s + materialCostCents(l.quantity.toString(), l.unitCost.toString()),
      0
    );

    const hasCost = o.costLines.length > 0 || outsourcedCents > 0;
    const costCents = hasCost ? lineCostCents + outsourcedCents : null;
    const profitCents = costCents === null ? null : sellingCents - costCents;
    const percentOnCost =
      costCents !== null && costCents > 0 && profitCents !== null
        ? (profitCents / costCents) * 100
        : null;

    return {
      orderId: o.id,
      orderNumber: o.orderNumber,
      orderDate: dateKey(o.orderDate),
      customer: o.customer.name,
      sellingCents,
      costCents,
      profitCents,
      percentOnCost,
    };
  });

  return { rows, capped: orders.length > MAX_ROWS };
}
