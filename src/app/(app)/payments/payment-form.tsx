"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  PAYMENT_METHODS,
  METHOD_LABELS,
  referenceLabel,
  referenceRequired,
} from "@/lib/payments";
import { formatCents } from "@/lib/money";
import type { PaymentFieldName, PaymentFormState } from "@/validations/payment";

type CustomerOption = { id: string; name: string; companyName: string | null };
type OrderOption = { id: string; customerId: string; label: string; balanceCents: number };

type Props = {
  action: (state: PaymentFormState, formData: FormData) => Promise<PaymentFormState>;
  customers: CustomerOption[];
  orders: OrderOption[];
  defaultDate: string;
  initialCustomerId: string;
  initialOrderId: string;
  backHref: string;
};

const emptyState: PaymentFormState = {};

const selectClass =
  "h-12 w-full rounded-md border border-input bg-transparent px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-blue-600";
const textareaClass =
  "w-full rounded-md border border-input bg-transparent px-3 py-2 text-base outline-none focus-visible:ring-2 focus-visible:ring-blue-600";

export function PaymentForm({
  action,
  customers,
  orders,
  defaultDate,
  initialCustomerId,
  initialOrderId,
  backHref,
}: Props) {
  const [state, formAction, pending] = useActionState(action, emptyState);

  const [customerId, setCustomerId] = useState(initialCustomerId);
  const [orderId, setOrderId] = useState(initialOrderId);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("CASH");
  // One unique key per opened form. It stops a double-click from saving two payments.
  const [submissionKey] = useState(() => crypto.randomUUID());

  const value = (field: PaymentFieldName, fallback = "") => state.values?.[field] ?? fallback;
  const error = (field: PaymentFieldName) => state.errors?.[field];

  const customerOrders = orders.filter((o) => o.customerId === customerId);
  const selectedOrder = customerOrders.find((o) => o.id === orderId);

  return (
    <form action={formAction} className="space-y-5">
      {state.message && (
        <p className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">{state.message}</p>
      )}

      <input type="hidden" name="submissionKey" value={submissionKey} />

      <div className="space-y-2">
        <Label htmlFor="customerId">Customer *</Label>
        <select
          id="customerId"
          name="customerId"
          value={customerId}
          onChange={(e) => {
            setCustomerId(e.target.value);
            setOrderId("");
          }}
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

      <div className="space-y-2">
        <Label htmlFor="orderId">For which order? (optional)</Label>
        <select
          id="orderId"
          name="orderId"
          value={orderId}
          onChange={(e) => setOrderId(e.target.value)}
          className={selectClass}
          disabled={!customerId}
        >
          <option value="">No order: advance / on account</option>
          {customerOrders.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
        {customerId && customerOrders.length === 0 && (
          <p className="text-sm text-gray-500">This customer has no orders with a balance.</p>
        )}
        {error("orderId") && <p className="text-sm text-red-600">{error("orderId")}</p>}
      </div>

      <div className="space-y-2">
        <Label htmlFor="amount">Amount (Rs.) *</Label>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            id="amount"
            name="amount"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="h-12 max-w-xs flex-1 text-base"
            required
          />
          {selectedOrder && (
            <button
              type="button"
              onClick={() =>
                setAmount((selectedOrder.balanceCents / 100).toFixed(2).replace(/\.00$/, ""))
              }
              className="inline-flex h-12 items-center rounded-md border px-4 text-sm font-medium hover:bg-gray-100"
            >
              Full balance ({formatCents(selectedOrder.balanceCents)})
            </button>
          )}
        </div>
        {error("amount") && <p className="text-sm text-red-600">{error("amount")}</p>}
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="paymentDate">Payment date *</Label>
          <Input
            id="paymentDate"
            name="paymentDate"
            type="date"
            defaultValue={value("paymentDate", defaultDate)}
            max={defaultDate}
            className="h-12 text-base"
            required
          />
          {error("paymentDate") && <p className="text-sm text-red-600">{error("paymentDate")}</p>}
        </div>

        <div className="space-y-2">
          <Label htmlFor="method">Payment method *</Label>
          <select
            id="method"
            name="method"
            value={method}
            onChange={(e) => setMethod(e.target.value)}
            className={selectClass}
          >
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {METHOD_LABELS[m]}
              </option>
            ))}
          </select>
          {error("method") && <p className="text-sm text-red-600">{error("method")}</p>}
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="referenceNo">{referenceLabel(method)}</Label>
        <Input
          id="referenceNo"
          name="referenceNo"
          defaultValue={value("referenceNo")}
          required={referenceRequired(method)}
          autoComplete="off"
          className="h-12 text-base"
        />
        {error("referenceNo") && <p className="text-sm text-red-600">{error("referenceNo")}</p>}
      </div>

      <div className="space-y-2">
        <Label htmlFor="notes">Notes</Label>
        <textarea
          id="notes"
          name="notes"
          rows={3}
          defaultValue={value("notes")}
          className={textareaClass}
        />
        {error("notes") && <p className="text-sm text-red-600">{error("notes")}</p>}
      </div>

      <div className="flex items-center gap-3">
        <Button
          type="submit"
          disabled={pending}
          className="h-12 bg-blue-600 px-6 text-base hover:bg-blue-700"
        >
          {pending ? "Saving..." : "Save Payment"}
        </Button>
        <Link href={backHref} className="px-3 py-3 text-base text-gray-600 underline">
          Cancel
        </Link>
      </div>
    </form>
  );
}

