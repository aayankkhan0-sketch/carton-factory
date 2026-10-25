"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { OrderFieldName, OrderFormState } from "@/validations/order";

type Customer = { id: string; name: string; companyName: string | null };

type Props = {
  action: (state: OrderFormState, formData: FormData) => Promise<OrderFormState>;
  customers: Customer[];
  defaultCustomerId: string;
  typedName: string | null;
  defaultOrderDate: string;
  defaultNotes: string;
  backHref: string;
};

const emptyState: OrderFormState = {};

const selectClass =
  "h-12 w-full rounded-md border border-input bg-transparent px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-blue-600";
const textareaClass =
  "w-full rounded-md border border-input bg-transparent px-3 py-2 text-base outline-none focus-visible:ring-2 focus-visible:ring-blue-600";

export function ConfirmForm({
  action,
  customers,
  defaultCustomerId,
  typedName,
  defaultOrderDate,
  defaultNotes,
  backHref,
}: Props) {
  const [state, formAction, pending] = useActionState(action, emptyState);

  const value = (field: OrderFieldName, fallback = "") => state.values?.[field] ?? fallback;
  const error = (field: OrderFieldName) => state.errors?.[field];

  return (
    <form action={formAction} className="space-y-5">
      {state.message && (
        <p className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">{state.message}</p>
      )}

      <div className="space-y-2">
        <Label htmlFor="customerId">Customer *</Label>
        {typedName && (
          <p className="rounded-lg bg-yellow-50 p-3 text-sm text-yellow-800">
            This quotation was prepared for &quot;{typedName}&quot;, who is not a registered
            customer. Choose the customer for this order, or{" "}
            <Link href="/customers/new" className="font-semibold underline">
              add a new customer
            </Link>{" "}
            first.
          </p>
        )}
        <select
          id="customerId"
          name="customerId"
          defaultValue={value("customerId", defaultCustomerId)}
          className={selectClass}
          required
        >
          <option value="" disabled>
            Choose a customer...
          </option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {c.companyName ? ` — ${c.companyName}` : ""}
            </option>
          ))}
        </select>
        {error("customerId") && <p className="text-sm text-red-600">{error("customerId")}</p>}
      </div>

      <div className="grid gap-5 sm:grid-cols-3">
        <div className="space-y-2">
          <Label htmlFor="orderDate">Order date *</Label>
          <Input
            id="orderDate"
            name="orderDate"
            type="date"
            defaultValue={value("orderDate", defaultOrderDate)}
            className="h-12 text-base"
            required
          />
          {error("orderDate") && <p className="text-sm text-red-600">{error("orderDate")}</p>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="deliveryDate">Delivery date *</Label>
          <Input
            id="deliveryDate"
            name="deliveryDate"
            type="date"
            defaultValue={value("deliveryDate")}
            className="h-12 text-base"
            required
          />
          {error("deliveryDate") && <p className="text-sm text-red-600">{error("deliveryDate")}</p>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="priority">Priority</Label>
          <select
            id="priority"
            name="priority"
            defaultValue={value("priority", "NORMAL")}
            className={selectClass}
          >
            <option value="NORMAL">Normal</option>
            <option value="URGENT">Urgent</option>
          </select>
          {error("priority") && <p className="text-sm text-red-600">{error("priority")}</p>}
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="notes">Notes</Label>
        <textarea
          id="notes"
          name="notes"
          rows={3}
          defaultValue={value("notes", defaultNotes)}
          className={textareaClass}
        />
        {error("notes") && <p className="text-sm text-red-600">{error("notes")}</p>}
      </div>

      <div className="flex items-center gap-3">
        <Button
          type="submit"
          disabled={pending}
          className="h-12 bg-green-700 px-6 text-base hover:bg-green-800"
        >
          {pending ? "Creating order..." : "Confirm and Create Order"}
        </Button>
        <Link href={backHref} className="px-3 py-3 text-base text-gray-600 underline">
          Cancel
        </Link>
      </div>
    </form>
  );
}
