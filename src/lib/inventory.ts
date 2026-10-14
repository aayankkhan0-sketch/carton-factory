export const INVENTORY_CATEGORIES = ["Raw Material", "Finished Goods", "Other"] as const;

export const INVENTORY_UNITS = ["KG", "Sheets", "Pieces", "Rolls", "Boxes", "Litres"] as const;

const DECIMAL_UNITS: readonly string[] = ["KG", "Litres"];

export function isDecimalUnit(unit: string): boolean {
  return DECIMAL_UNITS.includes(unit);
}

// Returns an error message, or null if the quantity is fine.
export function quantityError(
  raw: string,
  unit: string,
  label: string,
  allowZero: boolean
): string | null {
  const decimals = isDecimalUnit(unit);
  const pattern = decimals ? /^\d+(\.\d{1,2})?$/ : /^\d+$/;

  if (!pattern.test(raw)) {
    return decimals
      ? `${label} must be a number (up to 2 decimals)`
      : `${label} must be a whole number`;
  }
  const value = Number(raw);
  if (!allowZero && value <= 0) return `${label} must be above 0`;
  if (value > 100_000_000) return `${label} is too large`;
  return null;
}

export type StockStatus = "OUT" | "LOW" | "OK";

export function stockStatus(current: number, minimum: number): StockStatus {
  if (current <= 0) return "OUT";
  if (minimum > 0 && current <= minimum) return "LOW";
  return "OK";
}

export function formatQty(value: number | string, unit: string): string {
  const number = typeof value === "number" ? value : Number(value);
  return (
    number.toLocaleString("en-US", { maximumFractionDigits: 2 }) + " " + unit
  );
}

