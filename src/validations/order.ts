import { z } from "zod";
import { BOX_TYPES, PRIORITIES } from "@/lib/orders";
import { toCents } from "@/lib/money";

export const orderFieldNames = [
  "customerId",
  "orderDate",
  "deliveryDate",
  "priority",
  "notes",
  "manufacturerId",
  "manufacturerRate",
] as const;

export type OrderFieldName = (typeof orderFieldNames)[number];

export type OrderFormState = {
  errors?: Partial<Record<OrderFieldName, string>>;
  lineErrors?: string[];
  costingErrors?: string[];
  values?: Partial<Record<OrderFieldName, string>>;
  message?: string;
};

const NUMBER = /^\d+(\.\d{1,2})?$/;

function isRealDate(value: string): boolean {
  const d = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

const dateField = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid date")
  .refine(isRealDate, "Choose a valid date");

export const orderSchema = z
  .object({
    customerId: z.uuid("Choose a customer"),
    orderDate: dateField,
    deliveryDate: dateField,
    priority: z.enum(PRIORITIES, "Choose a priority"),
    notes: z.string().trim().max(1000, "Notes are too long"),
    manufacturerId: z.string().trim(),
    manufacturerRate: z.string().trim(),
  })
  .superRefine((d, ctx) => {
    if (d.deliveryDate < d.orderDate) {
      ctx.addIssue({
        code: "custom",
        message: "Delivery date cannot be before the order date",
        path: ["deliveryDate"],
      });
    }

    // "Made by" another factory needs a valid factory and a rate per box.
    if (d.manufacturerId !== "") {
      if (!z.uuid().safeParse(d.manufacturerId).success) {
        ctx.addIssue({
          code: "custom",
          message: "Choose a valid factory",
          path: ["manufacturerId"],
        });
      }
      if (!NUMBER.test(d.manufacturerRate)) {
        ctx.addIssue({
          code: "custom",
          message: "Enter the rate per box (up to 2 decimals)",
          path: ["manufacturerRate"],
        });
      } else if (Number(d.manufacturerRate) <= 0 || Number(d.manufacturerRate) > 1_000_000) {
        ctx.addIssue({
          code: "custom",
          message: "Rate must be above 0 and at most Rs. 1,000,000",
          path: ["manufacturerRate"],
        });
      }
    }
  });

// A size in inches that may be left empty.
const optionalSize = (label: string) =>
  z
    .string()
    .trim()
    .refine(
      (v) => v === "" || (NUMBER.test(v) && Number(v) > 0 && Number(v) <= 1000),
      `${label} must be a number between 0 and 1000, or leave it empty`
    )
    .default("");

export const lineSchema = z
  .object({
    boxType: z.enum(BOX_TYPES, "Choose a box type"),
    sizeLabel: z.string().trim().max(100, "Size note is too long"),
    length: z
      .string()
      .trim()
      .regex(NUMBER, "Length must be a number")
      .refine((v) => Number(v) > 0 && Number(v) <= 1000, "Length must be between 0 and 1000"),
    width: z
      .string()
      .trim()
      .regex(NUMBER, "Width must be a number")
      .refine((v) => Number(v) > 0 && Number(v) <= 1000, "Width must be between 0 and 1000"),
    height: z
      .string()
      .trim()
      .refine(
        (v) => v === "" || (NUMBER.test(v) && Number(v) <= 1000),
        "Height must be a number up to 1000, or leave it empty"
      ),
    quantity: z
      .string()
      .trim()
      .regex(/^\d+$/, "Quantity must be a whole number")
      .refine(
        (v) => Number(v) >= 1 && Number(v) <= 10_000_000,
        "Quantity must be between 1 and 10,000,000"
      ),
    rate: z
      .string()
      .trim()
      .regex(NUMBER, "Rate must be a number")
      .refine(
        (v) => Number(v) > 0 && Number(v) <= 1_000_000,
        "Rate must be above 0 and at most Rs. 1,000,000"
      ),
    cuttingLength: optionalSize("Cutting length"),
    cuttingWidth: optionalSize("Cutting width"),
    rollWidth: optionalSize("Roll size"),
  })
  .superRefine((d, ctx) => {
    if ((d.cuttingLength === "") !== (d.cuttingWidth === "")) {
      ctx.addIssue({
        code: "custom",
        message: "Enter both the cutting length and the cutting width, or leave both empty",
        path: ["cuttingLength"],
      });
    }
  });

export type OrderLine = z.infer<typeof lineSchema>;

export const MAX_LINES = 20;
const MAX_LINE_TOTAL_CENTS = 1_000_000_000_000; // Rs. 10,000,000,000

export function parseLines(raw: string): { lines: OrderLine[]; errors: string[] } {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { lines: [], errors: ["Add at least one box type."] };
  }

  if (!Array.isArray(data) || data.length === 0) {
    return { lines: [], errors: ["Add at least one box type."] };
  }
  if (data.length > MAX_LINES) {
    return {
      lines: [],
      errors: [`You can add up to ${MAX_LINES} box types per order.`],
    };
  }

  const lines: OrderLine[] = [];
  const errors: string[] = [];

  data.forEach((item, index) => {
    const result = lineSchema.safeParse(item);
    if (!result.success) {
      errors.push(`Box type ${index + 1}: ${result.error.issues[0].message}`);
      return;
    }
    const total = Number(result.data.quantity) * toCents(result.data.rate);
    if (total > MAX_LINE_TOTAL_CENTS) {
      errors.push(`Box type ${index + 1}: the total is too large. Please check quantity and rate.`);
      return;
    }
    lines.push(result.data);
  });

  return { lines, errors };
}
