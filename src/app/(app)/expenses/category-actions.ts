"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { parseCategoryName, type CategoryFormState } from "@/validations/expense";

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: unknown }).code === "P2002"
  );
}

function refresh() {
  revalidatePath("/expenses");
  revalidatePath("/expenses/new");
  revalidatePath("/expenses/categories");
}

export async function createCategory(
  _previous: CategoryFormState,
  formData: FormData
): Promise<CategoryFormState> {
  const raw = String(formData.get("name") ?? "");

  const user = await getCurrentUser();
  if (!user) return { error: "Your session has ended. Please log in again.", value: raw };
  if (!can(user.role, "expenses.manageCategories")) {
    return { error: "You do not have permission to add categories.", value: raw };
  }

  const parsed = parseCategoryName(raw);
  if (!parsed.name) return { error: parsed.error, value: raw };
  const name = parsed.name;

  const existing = await prisma.expenseCategory.findFirst({
    where: { factoryId: user.factoryId, name: { equals: name, mode: "insensitive" } },
    select: { archivedAt: true },
  });
  if (existing) {
    return {
      error: existing.archivedAt
        ? "An archived category has this name. Restore it instead."
        : "A category with this name already exists.",
      value: raw,
    };
  }

  try {
    await prisma.expenseCategory.create({ data: { factoryId: user.factoryId, name } });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { error: "A category with this name already exists.", value: raw };
    }
    throw error;
  }

  refresh();
  return { ok: true };
}

export async function archiveCategory(id: string) {
  const user = await getCurrentUser();
  if (!user || !can(user.role, "expenses.manageCategories")) return;
  if (!z.uuid().safeParse(id).success) return;

  await prisma.expenseCategory.updateMany({
    where: { id, factoryId: user.factoryId, archivedAt: null },
    data: { archivedAt: new Date() },
  });
  refresh();
}

export async function restoreCategory(id: string) {
  const user = await getCurrentUser();
  if (!user || !can(user.role, "expenses.manageCategories")) return;
  if (!z.uuid().safeParse(id).success) return;

  await prisma.expenseCategory.updateMany({
    where: { id, factoryId: user.factoryId, archivedAt: { not: null } },
    data: { archivedAt: null },
  });
  refresh();
}

