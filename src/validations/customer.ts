import { z } from "zod";

export type CustomerFieldName =
  | "name"
  | "companyName"
  | "phone"
  | "whatsapp"
  | "address"
  | "notes";

export const customerFields: CustomerFieldName[] = [
  "name",
  "companyName",
  "phone",
  "whatsapp",
  "address",
  "notes",
];

export type CustomerFormState = {
  errors?: Partial<Record<CustomerFieldName, string[]>>;
  values?: Partial<Record<CustomerFieldName, string>>;
  message?: string;
};

const phoneField = z
  .string()
  .trim()
  .max(20, "Phone number is too long")
  .refine(
    (v) => v === "" || /^[0-9+\-\s()]{7,20}$/.test(v),
    "Enter a valid phone number (numbers, +, - and spaces only)"
  );

export const customerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Customer name is required")
    .max(100, "Name is too long"),
  companyName: z.string().trim().max(150, "Company name is too long"),
  phone: phoneField,
  whatsapp: phoneField,
  address: z.string().trim().max(300, "Address is too long"),
  notes: z.string().trim().max(1000, "Notes are too long"),
});

