"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";
import type { SimpleState } from "@/lib/orders";
import {
  factoryFieldNames,
  parseFactoryForm,
  parseDisplayName,
  checkNewPassword,
  type FactoryFormState,
} from "@/validations/settings";

function refresh() {
  revalidatePath("/settings");
  revalidatePath("/", "layout");
}

export async function updateFactoryDetails(
  _previous: FactoryFormState,
  formData: FormData
): Promise<FactoryFormState> {
  const user = await getCurrentUser();
  if (!user) return { message: "Your session has ended. Please log in again." };
  if (!can(user.role, "settings.manage")) {
    return { message: "You do not have permission to change settings." };
  }

  const values = Object.fromEntries(
    factoryFieldNames.map((field) => [field, String(formData.get(field) ?? "")])
  );

  const parsed = parseFactoryForm(values);
  if (!parsed.data) return { errors: parsed.errors, values };

  await prisma.factory.update({
    where: { id: user.factoryId },
    data: {
      name: parsed.data.name,
      address: parsed.data.address || null,
      phone: parsed.data.phone || null,
    },
  });

  refresh();
  return { saved: true, values: parsed.data };
}

export async function updateStockRule(
  _previous: SimpleState,
  formData: FormData
): Promise<SimpleState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Your session has ended. Please log in again." };
  if (!can(user.role, "settings.manage")) {
    return { error: "You do not have permission to change settings." };
  }

  // An unticked checkbox sends nothing, so "on" means allowed.
  const allow = formData.get("allowNegativeStock") === "on";

  await prisma.factory.update({
    where: { id: user.factoryId },
    data: { allowNegativeStock: allow },
  });

  refresh();
  return { ok: true };
}

export async function updateDisplayName(
  _previous: SimpleState,
  formData: FormData
): Promise<SimpleState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Your session has ended. Please log in again." };
  if (!can(user.role, "settings.manage")) {
    return { error: "You do not have permission to change settings." };
  }

  const parsed = parseDisplayName(String(formData.get("fullName") ?? ""));
  if (!parsed.name) return { error: parsed.error };

  await prisma.user.update({
    where: { id: user.id },
    data: { fullName: parsed.name },
  });

  refresh();
  return { ok: true };
}

export async function changePassword(
  _previous: SimpleState,
  formData: FormData
): Promise<SimpleState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Your session has ended. Please log in again." };
  if (!can(user.role, "settings.manage")) {
    return { error: "You do not have permission to change settings." };
  }

  const current = String(formData.get("current") ?? "");
  const next = String(formData.get("next") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  const problem = checkNewPassword(current, next, confirm);
  if (problem) return { error: problem };

  const supabase = await createClient();

  const { data: authData } = await supabase.auth.getUser();
  const email = authData.user?.email;
  if (!email) return { error: "Your session has ended. Please log in again." };

  // Prove that the person typing knows the current password.
  const verify = await supabase.auth.signInWithPassword({ email, password: current });
  if (verify.error) return { error: "Your current password is wrong." };

  const update = await supabase.auth.updateUser({ password: next });
  if (update.error) {
    return { error: "The password could not be changed: " + update.error.message };
  }

  // Sign out every other device that was logged in with the old password.
  await supabase.auth.signOut({ scope: "others" });

  return { ok: true };
}
