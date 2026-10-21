import { z } from "zod";
import { toCents } from "@/lib/money";

export const MAX_MATERIAL_LINES = 30;
export const MAX_OTHER_LINES = 20;
const MAX_LINE_TOTAL_CENTS = 1_000_000_000_000; // Rs. 10,000,000,000

const NUMBER = /^\d+(\.\d{1,2})?$/;

const materialSchema = z.object({
  inventoryItemId: z.string().trim(),
  name: z.string().trim().min(1, "Material name is required").max(100, "Material name is too long"),
  quantity: z
    .string()
    .trim()
    .regex(NUMBER, "Quantity must be a number (up to 2 decimals)")
    .refine(
      (v) => Number(v) > 0 && Number(v) <= 10_000_000,
      "Quantity must be above 0 and at most 10,000,000"
    ),
  unit: z.string().trim().max(20, "Unit is too long"),
  unitCost: z
    .string()
    .trim()
    .regex(NUMBER, "Cost per unit must be a number (up to 2 decimals)")
    .refine(
      (v) => Number(v) > 0 && Number(v) <= 1_000_000,
      "Cost per unit must be above 0 and at most Rs. 1,000,000"
    ),
});

const otherSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100, "Name is too long"),
  amount: z
    .string()
    .trim()
    .regex(NUMBER, "Amount must be a number (up to 2 decimals)")
    .refine(
      (v) => Number(v) > 0 && Number(v) <= 1_000_000_000,
      "Amount must be above 0 and at most Rs. 1,000,000,000"
    ),
});

export type CostLineInput = {
  kind: "MATERIAL" | "OTHER";
  name: string;
  inventoryItemId: string | null;
  quantity: string;
  unit: string | null;
  unitCost: string;
};

export type CostingFormState = { costingErrors?: string[]; message?: string };

function readArray(raw: string): unknown[] | null {
  try {
    const data: unknown = JSON.parse(raw || "[]");
    return Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

export function parseCosting(
  materialsRaw: string,
  othersRaw: string
): { lines: CostLineInput[]; errors: string[] } {
  const materials = readArray(materialsRaw);
  const others = readArray(othersRaw);
  if (!materials || !others) {
    return { lines: [], errors: ["The costing could not be read. Please reload the page."] };
  }
  if (materials.length > MAX_MATERIAL_LINES) {
    return { lines: [], errors: [`You can add up to ${MAX_MATERIAL_LINES} materials.`] };
  }
  if (others.length > MAX_OTHER_LINES) {
    return { lines: [], errors: [`You can add up to ${MAX_OTHER_LINES} other costs.`] };
  }

  const lines: CostLineInput[] = [];
  const errors: string[] = [];

  materials.forEach((item, index) => {
    const result = materialSchema.safeParse(item);
    if (!result.success) {
      errors.push(`Material ${index + 1}: ${result.error.issues[0].message}`);
      return;
    }
    const d = result.data;
    if (d.inventoryItemId !== "" && !z.uuid().safeParse(d.inventoryItemId).success) {
      errors.push(`Material ${index + 1}: invalid inventory item`);
      return;
    }
    if (Number(d.quantity) * toCents(d.unitCost) > MAX_LINE_TOTAL_CENTS) {
      errors.push(`Material ${index + 1}: the total is too large. Please check quantity and cost.`);
      return;
    }
    lines.push({
      kind: "MATERIAL",
      name: d.name,
      inventoryItemId: d.inventoryItemId === "" ? null : d.inventoryItemId,
      quantity: d.quantity,
      unit: d.unit === "" ? null : d.unit,
      unitCost: d.unitCost,
    });
  });

  others.forEach((item, index) => {
    const result = otherSchema.safeParse(item);
    if (!result.success) {
      errors.push(`Other cost ${index + 1}: ${result.error.issues[0].message}`);
      return;
    }
    const d = result.data;
    lines.push({
      kind: "OTHER",
      name: d.name,
      inventoryItemId: null,
      quantity: "1",
      unit: null,
      unitCost: d.amount,
    });
  });

  return { lines, errors };
}

