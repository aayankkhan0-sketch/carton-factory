import { z } from "zod";
import { todayInKarachi } from "@/lib/dates";

export const quotationFieldNames = ["customerId", "customerName", "quoteDate", "notes"] as const;

export type QuotationFieldName = (typeof quotationFieldNames)[number];

export type QuotationFormState = {
  errors?: Partial<Record<QuotationFieldName, string>>;
  lineErrors?: string[];
  costingErrors?: string[];
  values?: Partial<Record<QuotationFieldName, string>>;
  message?: string;
};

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
  });

  