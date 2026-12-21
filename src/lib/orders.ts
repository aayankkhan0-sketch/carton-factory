export const BOX_TYPES = [
  "3-Ply Carton",
  "5-Ply Carton",
  "7-Ply Carton",
  "Gatta / Pasting Box",
  "Die-cut Box",
  "Other",
] as const;

export const PRIORITIES = ["NORMAL", "URGENT"] as const;

export const ORDER_STATUSES = [
  "PENDING",
  "CUTTING",
  "PRINTING",
  "PASTING",
  "QUALITY_CHECK",
  "READY",
  "PARTIALLY_DELIVERED",
  "DELIVERED",
  "CANCELLED",
] as const;

export type OrderStatusValue = (typeof ORDER_STATUSES)[number];

export const STATUS_LABELS: Record<OrderStatusValue, string> = {
  PENDING: "Pending",
  CUTTING: "Cutting",
  PRINTING: "Printing",
  PASTING: "Pasting",
  QUALITY_CHECK: "Quality Check",
  READY: "Ready",
  PARTIALLY_DELIVERED: "Partially Delivered",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

export const CLOSED_STATUSES: OrderStatusValue[] = ["DELIVERED", "CANCELLED"];

// The production stages a person can move an order through by hand.
export const FLOW_STATUSES = [
  "PENDING",
  "CUTTING",
  "PRINTING",
  "PASTING",
  "QUALITY_CHECK",
  "READY",
] as const;

export type FlowStatus = (typeof FLOW_STATUSES)[number];

export function isFlowStatus(value: string): value is FlowStatus {
  return (FLOW_STATUSES as readonly string[]).includes(value);
}

export type SimpleState = { error?: string; ok?: boolean };

export function formatOrderNumber(orderNumber: number): string {
  return "ORD-" + String(orderNumber).padStart(4, "0");
}


