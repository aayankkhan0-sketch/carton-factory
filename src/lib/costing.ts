import { toCents } from "@/lib/money";

export type MaterialOption = {
  id: string;
  name: string;
  unit: string;
  latestCost: string | null;
};

// Cost of one material line, in paisa (whole numbers, no rounding errors).
export function materialCostCents(
  quantity: string | number,
  unitCost: string | number | { toString(): string }
): number {
  return Math.round(Number(quantity.toString()) * toCents(unitCost));
}

// What to charge so that the profit is the given % on top of the cost.
export function suggestedSellingCents(totalCostCents: number, percent: number): number {
  return Math.round(totalCostCents * (1 + percent / 100));
}

// What another factory charges for making an order: boxes × rate per box, in paisa.
export function outsourcedCostCents(
  boxes: number,
  rate: string | number | { toString(): string } | null | undefined
): number {
  if (rate === null || rate === undefined) return 0;
  const cents = toCents(rate);
  return Number.isFinite(cents) && cents > 0 ? boxes * cents : 0;
}
