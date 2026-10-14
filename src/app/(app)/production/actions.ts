"use server";

import { revalidatePath } from "next/cache";
import { changeOrderStatus } from "../orders/manage-actions";
import type { SimpleState } from "@/lib/orders";

// Uses the same checks and history as the order page, then refreshes this screen.
export async function advanceFromQueue(
  orderId: string,
  previous: SimpleState,
  formData: FormData
): Promise<SimpleState> {
  const result = await changeOrderStatus(orderId, previous, formData);
  revalidatePath("/production");
  return result;
}
