import { z } from "zod";
import { quantityError } from "@/lib/inventory";
import { todayInKarachi } from "@/lib/dates";

export const stockFieldNames = [
  "txDate",
  "quantity",
  "supplierId",
  "supplierName",
  "unitCost",
  "orderId",
  "direction",
  "note",
] as const;

export type StockFieldName = (typeof stockFieldNames)[number];
export type StockKind = "in" | "out" | "adjust";

export function isStockKind(value: string): value is StockKind {
  return value === "in" || value === "out" || value === "adjust";
}

export type StockFormState = {
  errors?: Partial<Record<StockFieldName, string>>;
  values?: Partial<Record<StockFieldName, string>>;
  message?: string;
};

export type ParsedStock = {
  txDate: string;
  quantity: string;
  note: string;
  supplierId: string;
  supplierName: string;
  unitCost: string;
  orderId: string;
  direction: "increase" | "decrease";
};

function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function parseStockForm(
  kind: StockKind,
  unit: string,
  canViewCosts: boolean,
  raw: Record<string, string>
): { errors: Partial<Record<StockFieldName, string>>; data: ParsedStock | null } {
  const errors: Partial<Record<StockFieldName, string>> = {};

  const txDate = (raw.txDate ?? "").trim();
  if (!isRealDate(txDate)) {
    errors.txDate = "Choose a valid date";
  } else if (txDate > todayInKarachi()) {
    errors.txDate = "The date cannot be in the future";
  }

  const quantity = (raw.quantity ?? "").trim();
  const quantityProblem = quantityError(quantity, unit, "Quantity", false);
  if (quantityProblem) errors.quantity = quantityProblem;

  const note = (raw.note ?? "").trim();
  if (note.length > 300) {
    errors.note = "Note is too long (300 letters maximum)";
  } else if (kind === "adjust" && note.length < 3) {
    errors.note = "Please write a reason (at least 3 letters)";
  }

  const supplierId = kind === "in" ? (raw.supplierId ?? "").trim() : "";
  if (supplierId !== "" && !z.uuid().safeParse(supplierId).success) {
    errors.supplierId = "Choose a valid supplier";
  }

  // A typed name is only used when no supplier account is chosen.
  const supplierName = kind === "in" && supplierId === "" ? (raw.supplierName ?? "").trim() : "";
  if (supplierName.length > 100) errors.supplierName = "Supplier name is too long";

  let unitCost = "";
  if (kind === "in" && canViewCosts) {
    unitCost = (raw.unitCost ?? "").trim();
    if (unitCost !== "") {
      if (!/^\d+(\.\d{1,2})?$/.test(unitCost)) {
        errors.unitCost = "Cost must be a number (up to 2 decimals)";
      } else if (Number(unitCost) <= 0 || Number(unitCost) > 1_000_000) {
        errors.unitCost = "Cost must be above 0 and at most Rs. 1,000,000";
      }
    } else if (supplierId !== "") {
      errors.unitCost =
        "Enter the cost per unit, so this purchase is added to the supplier's khata (or choose 'No supplier account')";
    }
  }

  let orderId = "";
  if (kind === "out") {
    orderId = (raw.orderId ?? "").trim();
    if (orderId !== "" && !z.uuid().safeParse(orderId).success) {
      errors.orderId = "Choose a valid order";
    }
  }

  const direction =
    raw.direction === "increase" ? "increase" : raw.direction === "decrease" ? "decrease" : null;
  if (kind === "adjust" && !direction) errors.direction = "Choose increase or decrease";

  if (Object.keys(errors).length > 0) return { errors, data: null };

  return {
    errors,
    data: {
      txDate,
      quantity,
      note,
      supplierId,
      supplierName,
      unitCost,
      orderId,
      direction: direction ?? "increase",
    },
  };
}
