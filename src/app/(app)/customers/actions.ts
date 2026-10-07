"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import {
  customerSchema,
  customerFields,
  type CustomerFormState,
} from "@/validations/customer";

function readValues(formData: FormData) {
  return Object.fromEntries(
    customerFields.map((field) => [field, String(formData.get(field) ?? "")])
  );
}

export async function createCustomer(
  _previous: CustomerFormState,
  formData: FormData
): Promise<CustomerFormState> {
  const user = await getCurrentUser();
  if (!user) {
    return { message: "Your session has ended. Please log in again." };
  }
  if (!can(user.role, "customers.create")) {
    return { message: "You do not have permission to add customers." };
  }

  const values = readValues(formData);
  const parsed = customerSchema.safeParse(values);
  if (!parsed.success) {
    return { errors: z.flattenError(parsed.error).fieldErrors, values };
  }

  const d = parsed.data;
  await prisma.customer.create({
    data: {
      factoryId: user.factoryId,
      name: d.name,
      companyName: d.companyName || null,
      phone: d.phone || null,
      whatsapp: d.whatsapp || null,
      address: d.address || null,
      notes: d.notes || null,
    },
  });

  revalidatePath("/customers");
  redirect("/customers");
}

export async function updateCustomer(
  id: string,
  _previous: CustomerFormState,
  formData: FormData
): Promise<CustomerFormState> {
  const user = await getCurrentUser();
  if (!user) {
    return { message: "Your session has ended. Please log in again." };
  }
  if (!can(user.role, "customers.edit")) {
    return { message: "You do not have permission to edit customers." };
  }
  if (!z.uuid().safeParse(id).success) {
    return { message: "Customer not found." };
  }

  const values = readValues(formData);
  const parsed = customerSchema.safeParse(values);
  if (!parsed.success) {
    return { errors: z.flattenError(parsed.error).fieldErrors, values };
  }

  const d = parsed.data;
  const result = await prisma.customer.updateMany({
    where: { id, factoryId: user.factoryId },
    data: {
      name: d.name,
      companyName: d.companyName || null,
      phone: d.phone || null,
      whatsapp: d.whatsapp || null,
      address: d.address || null,
      notes: d.notes || null,
    },
  });

  if (result.count === 0) {
    return { message: "Customer not found." };
  }

  revalidatePath("/customers");
  revalidatePath(`/customers/${id}`);
  redirect(`/customers/${id}`);
}

export async function archiveCustomer(id: string) {
  const user = await getCurrentUser();
  if (!user || !can(user.role, "customers.archive")) return;
  if (!z.uuid().safeParse(id).success) return;

  await prisma.customer.updateMany({
    where: { id, factoryId: user.factoryId, archivedAt: null },
    data: { archivedAt: new Date() },
  });

  revalidatePath("/customers");
  redirect("/customers");
}

export async function restoreCustomer(id: string) {
  const user = await getCurrentUser();
  if (!user || !can(user.role, "customers.archive")) return;
  if (!z.uuid().safeParse(id).success) return;

  await prisma.customer.updateMany({
    where: { id, factoryId: user.factoryId, archivedAt: { not: null } },
    data: { archivedAt: null },
  });

  revalidatePath("/customers");
  revalidatePath(`/customers/${id}`);
  redirect(`/customers/${id}`);
}

