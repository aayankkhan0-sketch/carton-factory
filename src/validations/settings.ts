export const factoryFieldNames = ["name", "address", "phone"] as const;

export type FactoryFieldName = (typeof factoryFieldNames)[number];

export type FactoryFormState = {
  errors?: Partial<Record<FactoryFieldName, string>>;
  values?: Partial<Record<FactoryFieldName, string>>;
  message?: string;
  saved?: boolean;
};

export function parseFactoryForm(raw: Record<string, string>): {
  errors: Partial<Record<FactoryFieldName, string>>;
  data: { name: string; address: string; phone: string } | null;
} {
  const errors: Partial<Record<FactoryFieldName, string>> = {};

  const name = (raw.name ?? "").trim().replace(/\s+/g, " ");
  if (name.length < 2) errors.name = "Factory name must be at least 2 letters";
  else if (name.length > 100) errors.name = "Factory name is too long (100 letters maximum)";

  const address = (raw.address ?? "").trim();
  if (address.length > 200) errors.address = "Address is too long (200 letters maximum)";

  const phone = (raw.phone ?? "").trim();
  if (phone !== "" && !/^[0-9+\-\s()]{7,30}$/.test(phone)) {
    errors.phone = "Enter a valid phone number (numbers, +, - and spaces only)";
  }

  if (Object.keys(errors).length > 0) return { errors, data: null };
  return { errors, data: { name, address, phone } };
}

export function parseDisplayName(raw: string): { name?: string; error?: string } {
  const name = raw.trim().replace(/\s+/g, " ");
  if (name.length < 2) return { error: "Your name must be at least 2 letters." };
  if (name.length > 60) return { error: "Your name is too long (60 letters maximum)." };
  return { name };
}

// Returns an error message, or null if the new password is acceptable.
export function checkNewPassword(current: string, next: string, confirm: string): string | null {
  if (current === "") return "Enter your current password.";
  if (next.length < 10) return "The new password must be at least 10 characters.";
  if (next.length > 72) return "The new password is too long (72 characters maximum).";
  if (!/[A-Za-z]/.test(next) || !/\d/.test(next)) {
    return "Use both letters and numbers in the new password.";
  }
  if (next === current) return "The new password must be different from the current one.";
  if (next !== confirm) return "The two new passwords do not match.";
  return null;
}
