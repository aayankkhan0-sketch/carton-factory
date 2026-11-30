"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SUPPLIER_TYPES, SUPPLIER_TYPE_LABELS } from "@/lib/supplier-types";
import {
  PAYMENT_METHODS,
  METHOD_LABELS,
  referenceLabel,
  referenceRequired,
} from "@/lib/payments";
import { formatCents } from "@/lib/money";
import type { SimpleState } from "@/lib/orders";
import type {
  SupplierFieldName,
  SupplierFormState,
  SupplierPaymentFieldName,
  SupplierPaymentFormState,
  SupplierBillFieldName,
  SupplierBillFormState,
} from "@/validations/supplier";

const selectClass =
  "h-12 w-full rounded-md border border-input bg-transparent px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-blue-600";
const textareaClass =
  "w-full rounded-md border border-input bg-transparent px-3 py-2 text-base outline-none focus-visible:ring-2 focus-visible:ring-blue-600";
const submitClass = "h-12 bg-blue-600 px-6 text-base hover:bg-blue-700";

function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">{message}</p>;
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="text-sm text-red-600">{message}</p>;
}

// ---------- Supplier details ----------

export function SupplierForm({
  action,
  initial,
  submitLabel,
  cancelHref,
}: {
  action: (state: SupplierFormState, formData: FormData) => Promise<SupplierFormState>;
  initial?: Partial<Record<SupplierFieldName, string>>;
  submitLabel: string;
  cancelHref: string;
}) {
  const [state, formAction, pending] = useActionState(action, {} as SupplierFormState);

  const value = (field: SupplierFieldName, fallback = "") =>
    state.values?.[field] ?? initial?.[field] ?? fallback;
  const error = (field: SupplierFieldName) => state.errors?.[field];

  return (
    <form action={formAction} className="space-y-5">
      <FormError message={state.message} />

      <div className="space-y-2">
        <Label htmlFor="name">Supplier name *</Label>
        <Input
          id="name"
          name="name"
          defaultValue={value("name")}
          placeholder="e.g. Ali Roll Traders"
          className="h-12 text-base"
          required
        />
        <FieldError message={error("name")} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="type">Type *</Label>
        <select id="type" name="type" defaultValue={value("type", "ROLL")} className={selectClass}>
          {SUPPLIER_TYPES.map((t) => (
            <option key={t} value={t}>
              {SUPPLIER_TYPE_LABELS[t]}
            </option>
          ))}
        </select>
        <FieldError message={error("type")} />
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="phone">Phone</Label>
          <Input id="phone" name="phone" type="tel" defaultValue={value("phone")} className="h-12 text-base" />
          <FieldError message={error("phone")} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="whatsapp">WhatsApp</Label>
          <Input
            id="whatsapp"
            name="whatsapp"
            type="tel"
            defaultValue={value("whatsapp")}
            className="h-12 text-base"
          />
          <FieldError message={error("whatsapp")} />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="address">Address</Label>
        <textarea id="address" name="address" rows={2} defaultValue={value("address")} className={textareaClass} />
        <FieldError message={error("address")} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="notes">Notes</Label>
        <textarea id="notes" name="notes" rows={3} defaultValue={value("notes")} className={textareaClass} />
        <FieldError message={error("notes")} />
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending} className={submitClass}>
          {pending ? "Saving..." : submitLabel}
        </Button>
        <Link href={cancelHref} className="px-3 py-3 text-base text-gray-600 underline">
          Cancel
        </Link>
      </div>
    </form>
  );
}

// ---------- Payment to a supplier ----------

export function SupplierPaymentForm({
  action,
  submissionKey,
  defaultDate,
  owedCents,
  backHref,
}: {
  action: (
    state: SupplierPaymentFormState,
    formData: FormData
  ) => Promise<SupplierPaymentFormState>;
  submissionKey: string;
  defaultDate: string;
  owedCents: number;
  backHref: string;
}) {
  const [state, formAction, pending] = useActionState(action, {} as SupplierPaymentFormState);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("CASH");

  const value = (field: SupplierPaymentFieldName, fallback = "") =>
    state.values?.[field] ?? fallback;
  const error = (field: SupplierPaymentFieldName) => state.errors?.[field];

  return (
    <form action={formAction} className="space-y-5">
      <FormError message={state.message} />
      <input type="hidden" name="submissionKey" value={submissionKey} />

      <div className="space-y-2">
        <Label htmlFor="amount">Amount paid (Rs.) *</Label>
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
          {owedCents > 0 && (
            <button
              type="button"
              onClick={() => setAmount((owedCents / 100).toFixed(2).replace(/\.00$/, ""))}
              className="inline-flex h-12 items-center rounded-md border px-4 text-sm font-medium hover:bg-gray-100"
            >
              Full balance ({formatCents(owedCents)})
            </button>
          )}
        </div>
        <FieldError message={error("amount")} />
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
          <FieldError message={error("paymentDate")} />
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
          <FieldError message={error("method")} />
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
        <FieldError message={error("referenceNo")} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="notes">Notes</Label>
        <textarea id="notes" name="notes" rows={3} defaultValue={value("notes")} className={textareaClass} />
        <FieldError message={error("notes")} />
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending} className={submitClass}>
          {pending ? "Saving..." : "Save Payment"}
        </Button>
        <Link href={backHref} className="px-3 py-3 text-base text-gray-600 underline">
          Cancel
        </Link>
      </div>
    </form>
  );
}

// ---------- Bill added by hand ----------

export function SupplierBillForm({
  action,
  categories,
  defaultCategoryId,
  submissionKey,
  defaultDate,
  backHref,
}: {
  action: (state: SupplierBillFormState, formData: FormData) => Promise<SupplierBillFormState>;
  categories: { id: string; name: string }[];
  defaultCategoryId: string;
  submissionKey: string;
  defaultDate: string;
  backHref: string;
}) {
  const [state, formAction, pending] = useActionState(action, {} as SupplierBillFormState);

  const value = (field: SupplierBillFieldName, fallback = "") => state.values?.[field] ?? fallback;
  const error = (field: SupplierBillFieldName) => state.errors?.[field];

  return (
    <form action={formAction} className="space-y-5">
      <FormError message={state.message} />
      <input type="hidden" name="submissionKey" value={submissionKey} />

      <div className="space-y-2">
        <Label htmlFor="description">What is this bill for? *</Label>
        <Input
          id="description"
          name="description"
          defaultValue={value("description")}
          placeholder="e.g. Outside manufacturing, ORD-0012"
          className="h-12 text-base"
          required
        />
        <FieldError message={error("description")} />
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="amount">Bill amount (Rs.) *</Label>
          <Input
            id="amount"
            name="amount"
            inputMode="decimal"
            defaultValue={value("amount")}
            className="h-12 text-base"
            required
          />
          <FieldError message={error("amount")} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="billDate">Bill date *</Label>
          <Input
            id="billDate"
            name="billDate"
            type="date"
            defaultValue={value("billDate", defaultDate)}
            max={defaultDate}
            className="h-12 text-base"
            required
          />
          <FieldError message={error("billDate")} />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="categoryId">Expense category *</Label>
        <select
          id="categoryId"
          name="categoryId"
          defaultValue={value("categoryId", defaultCategoryId)}
          className={selectClass}
          required
        >
          <option value="" disabled>
            Choose a category...
          </option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <FieldError message={error("categoryId")} />
        <p className="text-sm text-gray-500">
          The bill is also counted in your Expenses report under this category. Record material
          purchases in Inventory (Stock In) instead, so your stock stays right.
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="notes">Notes</Label>
        <textarea id="notes" name="notes" rows={3} defaultValue={value("notes")} className={textareaClass} />
        <FieldError message={error("notes")} />
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending} className={submitClass}>
          {pending ? "Saving..." : "Save Bill"}
        </Button>
        <Link href={backHref} className="px-3 py-3 text-base text-gray-600 underline">
          Cancel
        </Link>
      </div>
    </form>
  );
}

// ---------- Void a payment or a bill ----------

export function VoidEntry({
  action,
  label,
}: {
  action: (state: SimpleState, formData: FormData) => Promise<SimpleState>;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(action, {} as SimpleState);

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-sm text-red-700 underline">
        {label}
      </button>
    );
  }

  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!window.confirm("Void this entry? The balance will be recalculated.")) e.preventDefault();
      }}
      className="mt-2 space-y-3 rounded-xl border border-red-200 bg-red-50 p-3"
    >
      {state.error && <p className="text-sm font-medium text-red-700">{state.error}</p>}
      <textarea
        name="reason"
        rows={2}
        placeholder="Why is this being voided?"
        className="w-full rounded-md border border-red-300 bg-white px-3 py-2 text-base outline-none"
        required
      />
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-10 items-center rounded-md bg-red-700 px-4 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-50"
        >
          {pending ? "Voiding..." : "Confirm Void"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="text-sm text-gray-700 underline">
          Keep entry
        </button>
      </div>
    </form>
  );
}

// ---------- Archive ----------

export function ArchiveSupplierButton({ action }: { action: () => Promise<void> }) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        const ok = window.confirm(
          "Archive this supplier? It will be hidden from the list. The khata and history stay safe, and you can restore it later."
        );
        if (!ok) e.preventDefault();
      }}
    >
      <button
        type="submit"
        className="inline-flex h-11 items-center rounded-md border border-red-300 px-5 text-base font-medium text-red-700 hover:bg-red-50"
      >
        Archive Supplier
      </button>
    </form>
  );
}
