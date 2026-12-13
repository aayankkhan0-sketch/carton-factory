import { z } from "zod";
import { todayInKarachi } from "@/lib/dates";

const NUMBER = /^\d+(\.\d{1,2})?$/;

function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

// ---------- Registering a roll ----------

export const rollFieldNames = [
  "itemId",
  "supplierId",
  "millName",
  "millRollNo",
  "quality",
  "widthInches",
  "weightKg",
  "costPerKg",
  "receivedDate",
  "notes",
] as const;

export type RollFieldName = (typeof rollFieldNames)[number];

export type RollFormState = {
  errors?: Partial<Record<RollFieldName, string>>;
  values?: Partial<Record<RollFieldName, string>>;
  message?: string;
};

export type ParsedRoll = {
  itemId: string;
  supplierId: string;
  millName: string;
  millRollNo: string;
  quality: string;
  widthInches: string;
  weightKg: string;
  costPerKg: string;
  receivedDate: string;
  notes: string;
};

export function parseRollForm(
  raw: Record<string, string>,
  canViewCosts: boolean
): { errors: Partial<Record<RollFieldName, string>>; data: ParsedRoll | null } {
  const errors: Partial<Record<RollFieldName, string>> = {};

  const itemId = (raw.itemId ?? "").trim();
  if (!z.uuid().safeParse(itemId).success) errors.itemId = "Choose the paper type";

  const supplierId = (raw.supplierId ?? "").trim();
  if (supplierId !== "" && !z.uuid().safeParse(supplierId).success) {
    errors.supplierId = "Choose a valid supplier";
  }

  const millName = (raw.millName ?? "").trim();
  if (millName.length > 100) errors.millName = "Name is too long (100 letters maximum)";

  const millRollNo = (raw.millRollNo ?? "").trim();
  if (millRollNo.length > 50) errors.millRollNo = "Roll number is too long (50 letters maximum)";

  const quality = (raw.quality ?? "").trim();
  if (quality.length > 100) errors.quality = "Quality is too long (100 letters maximum)";

  const widthInches = (raw.widthInches ?? "").trim();
  if (!NUMBER.test(widthInches)) {
    errors.widthInches = "Width must be a number (up to 2 decimals)";
  } else if (Number(widthInches) <= 0 || Number(widthInches) > 1000) {
    errors.widthInches = "Width must be between 0 and 1000 inches";
  }

  const weightKg = (raw.weightKg ?? "").trim();
  if (!NUMBER.test(weightKg)) {
    errors.weightKg = "Weight must be a number (up to 2 decimals)";
  } else if (Number(weightKg) <= 0 || Number(weightKg) > 100_000_000) {
    errors.weightKg = "Weight must be above 0 and at most 100,000,000 kg";
  }

  let costPerKg = "";
  if (canViewCosts) {
    costPerKg = (raw.costPerKg ?? "").trim();
    if (costPerKg !== "") {
      if (!NUMBER.test(costPerKg)) {
        errors.costPerKg = "Cost must be a number (up to 2 decimals)";
      } else if (Number(costPerKg) <= 0 || Number(costPerKg) > 1_000_000) {
        errors.costPerKg = "Cost must be above 0 and at most Rs. 1,000,000";
      }
    } else if (supplierId !== "") {
      errors.costPerKg =
        "Enter the cost per kg, so this roll is added to the supplier's khata (or choose 'No supplier account')";
    }
  }

  const receivedDate = (raw.receivedDate ?? "").trim();
  if (!isRealDate(receivedDate)) {
    errors.receivedDate = "Choose a valid date";
  } else if (receivedDate > todayInKarachi()) {
    errors.receivedDate = "The date cannot be in the future";
  }

  const notes = (raw.notes ?? "").trim();
  if (notes.length > 300) errors.notes = "Notes are too long (300 letters maximum)";

  if (Object.keys(errors).length > 0) return { errors, data: null };

  return {
    errors,
    data: {
      itemId,
      supplierId,
      millName,
      millRollNo,
      quality,
      widthInches,
      weightKg,
      costPerKg,
      receivedDate,
      notes,
    },
  };
}

// ---------- Using a roll ----------

export const useRollFieldNames = ["orderId", "quantity", "usedDate", "note"] as const;

export type UseRollFieldName = (typeof useRollFieldNames)[number];

export type UseRollFormState = {
  errors?: Partial<Record<UseRollFieldName, string>>;
  values?: Partial<Record<UseRollFieldName, string>>;
  message?: string;
};

export function parseUseRoll(raw: Record<string, string>): {
  errors: Partial<Record<UseRollFieldName, string>>;
  data: { orderId: string; quantity: string; usedDate: string; note: string } | null;
} {
  const errors: Partial<Record<UseRollFieldName, string>> = {};

  const orderId = (raw.orderId ?? "").trim();
  if (orderId !== "" && !z.uuid().safeParse(orderId).success) {
    errors.orderId = "Choose a valid order";
  }

  const quantity = (raw.quantity ?? "").trim();
  if (!NUMBER.test(quantity)) {
    errors.quantity = "Weight must be a number (up to 2 decimals)";
  } else if (Number(quantity) <= 0) {
    errors.quantity = "Weight must be above 0";
  }

  const usedDate = (raw.usedDate ?? "").trim();
  if (!isRealDate(usedDate)) {
    errors.usedDate = "Choose a valid date";
  } else if (usedDate > todayInKarachi()) {
    errors.usedDate = "The date cannot be in the future";
  }

  const note = (raw.note ?? "").trim();
  if (note.length > 200) errors.note = "Note is too long (200 letters maximum)";

  if (Object.keys(errors).length > 0) return { errors, data: null };
  return { errors, data: { orderId, quantity, usedDate, note } };
}
