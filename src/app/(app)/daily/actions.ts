"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { toDateOnly, todayInKarachi } from "@/lib/dates";
import type { SimpleState } from "@/lib/orders";

function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

// "The cash drawer held this much at the START of this day."
export async function setOpeningCash(
  _previous: SimpleState,
  formData: FormData
): Promise<SimpleState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Your session has ended. Please log in again." };
  if (!can(user.role, "settings.manage")) {
    return { error: "You do not have permission to change this." };
  }

  const amount = String(formData.get("amount") ?? "").trim();
  const asOf = String(formData.get("asOf") ?? "").trim();

  if (!/^\d+(\.\d{1,2})?$/.test(amount)) {
    return { error: "Enter the cash amount as a number (up to 2 decimals). Use 0 if the drawer is empty." };
  }
  if (Number(amount) > 10_000_000_000) return { error: "That amount is too large." };

  if (!isRealDate(asOf)) return { error: "Choose a valid date." };
  if (asOf > todayInKarachi()) return { error: "The date cannot be in the future." };

  await prisma.factory.update({
    where: { id: user.factoryId },
    data: {
      cashOpeningBalance: Number(amount).toFixed(2),
      cashOpeningDate: toDateOnly(asOf),
    },
  });

  revalidatePath("/daily");
  return { ok: true };
}
