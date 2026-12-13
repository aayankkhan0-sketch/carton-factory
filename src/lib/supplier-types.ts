export const SUPPLIER_TYPES = ["ROLL", "PAPER", "MANUFACTURER", "DRIVER", "OTHER"] as const;

export type SupplierTypeValue = (typeof SUPPLIER_TYPES)[number];

export const SUPPLIER_TYPE_LABELS: Record<SupplierTypeValue, string> = {
  ROLL: "Roll seller",
  PAPER: "Paper seller",
  MANUFACTURER: "Other factory (manufacturer)",
  DRIVER: "Driver / transporter",
  OTHER: "Other",
};

export function isSupplierType(value: string): value is SupplierTypeValue {
  return (SUPPLIER_TYPES as readonly string[]).includes(value);
}
