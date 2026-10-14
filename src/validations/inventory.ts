import { z } from "zod";
import {
  INVENTORY_CATEGORIES,
  INVENTORY_UNITS,
  quantityError,
} from "@/lib/inventory";

export const itemFieldNames = [
  "name",
  "category",
  "unit",
  "minStock",
  "openingQty",
  "notes",
] as const;

export type ItemFieldName = (typeof itemFieldNames)[number];

export type ItemFormState = {
  errors?: Partial<Record<ItemFieldName, string>>;
  values?: Partial<Record<ItemFieldName, string>>;
  message?: string;
};

export const itemSchema = z
  .object({
    name: z.string().trim().min(1, "Item name is required").max(100, "Name is too long"),
    category: z.enum(INVENTORY_CATEGORIES, "Choose a category"),
    unit: z.enum(INVENTORY_UNITS, "Choose a unit"),
    minStock: z.string().trim(),
    openingQty: z.string().trim(),
    notes: z.string().trim().max(500, "Notes are too long"),
  })
  .superRefine((d, ctx) => {
    const minimum = d.minStock === "" ? "0" : d.minStock;
    const minError = quantityError(minimum, d.unit, "Minimum stock", true);
    if (minError) ctx.addIssue({ code: "custom", message: minError, path: ["minStock"] });

    if (d.openingQty !== "") {
      const openError = quantityError(d.openingQty, d.unit, "Opening quantity", false);
      if (openError) ctx.addIssue({ code: "custom", message: openError, path: ["openingQty"] });
    }
  });

  