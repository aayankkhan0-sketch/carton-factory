import { z } from "zod";
import { todayInKarachi } from "@/lib/dates";

export const quotationFieldNames = [
  "customerId",
  "customerName",
  "quoteDate",
  "notes",
  "manufacturerId",
  "manufacturerRate",
] as const;

export type QuotationFieldName = (typeof quotationFieldNames)[number];

export type QuotationFormState = {
  errors?: Partial<Record<QuotationFieldName, string>>;
  lineErrors?: string[];
  costingErrors?: string[];
  values?: Partial<Record<QuotationFieldName, string>>;
  message?: string;
};

const NUMBER = /^\d+(\.\d{1,2})?$/;

function isRealDate(value: string): boolean {
  const d = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export const quotationSchema = z
  .object({
    customerId: z.string().trim(),
    customerName: z.string().trim().max(100, "Name is too long"),
    quoteDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid date")
      .refine(isRealDate, "Choose a valid date"),
    notes: z.string().trim().max(1000, "Notes are too long"),
    manufacturerId: z.string().trim(),
    manufacturerRate: z.string().trim(),
  })
  .superRefine((d, ctx) => {
    if (d.customerId !== "" && !z.uuid().safeParse(d.customerId).success) {
      ctx.addIssue({ code: "custom", message: "Choose a valid customer", path: ["customerId"] });
    } else if (d.customerId === "" && d.customerName === "") {
      ctx.addIssue({
        code: "custom",
        message: "Choose a customer or type a name",
        path: ["customerName"],
      });
    }
    if (d.quoteDate > todayInKarachi()) {
      ctx.addIssue({
        code: "custom",
        message: "The date cannot be in the future",
        path: ["quoteDate"],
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
  