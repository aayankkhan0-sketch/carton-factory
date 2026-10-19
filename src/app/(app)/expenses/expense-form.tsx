"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PAYMENT_METHODS, METHOD_LABELS } from "@/lib/payments";
import type { ExpenseFieldName, ExpenseFormState } from "@/validations/expense";

type Props = {
  action: (state: ExpenseFormState, formData: FormData) => Promise<ExpenseFormState>;
  categories: { id: string; name: string }[];
  defaultDate: string;
  submissionKey: string;
  backHref: string;
};

const emptyState: ExpenseFormState = {};

const selectClass =
  "h-12 w-full rounded-md border border-input bg-transparent px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-blue-600";
const textareaClass =
  "w-full rounded-md border border-input bg-transparent px-3 py-2 text-base outline-none focus-visible:ring-2 focus-visible:ring-blue-600";

export function ExpenseForm({ action, categories, defaultDate, submissionKey, backHref }: Props) {
  const [state, formAction, pending] = useActionState(action, emptyState);

  const value = (field: ExpenseFieldName, fallback = "") => state.values?.[field] ?? fallback;
  const error = (field: ExpenseFieldName) => state.errors?.[field];

  return (
    <form action={formAction} className="space-y-5">
      {state.message && (
        <p className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">{state.message}</p>
      )}

      <input type="hidden" name="submissionKey" value={submissionKey} />

      <div className="space-y-2">
        <Label htmlFor="categoryId">Category *</Label>
        <select
          id="categoryId"
          name="categoryId"
          defaultValue={value("categoryId")}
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
        {error("categoryId") && <p className="text-sm text-red-600">{error("categoryId")}</p>}
        <p className="text-sm text-gray-500">
          Raw material purchases are recorded in Inventory (Stock In) and counted automatically.
        </p>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="amount">Amount (Rs.) *</Label>
          <Input
            id="amount"
            name="amount"
            inputMode="decimal"
            defaultValue={value("amount")}
            className="h-12 text-base"
            required
          />
          {error("amount") && <p className="text-sm text-red-600">{error("amount")}</p>}
        </div>

        <div className="space-y-2">
          <Label htmlFor="expenseDate">Date *</Label>
          <Input
            id="expenseDate"
            name="expenseDate"
            type="date"
            defaultValue={value("expenseDate", defaultDate)}
            max={defaultDate}
            className="h-12 text-base"
            required
          />
          {error("expenseDate") && <p className="text-sm text-red-600">{error("expenseDate")}</p>}
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="description">What was this for? *</Label>
        <Input
          id="description"
          name="description"
          defaultValue={value("description")}
          placeholder="e.g. September electricity bill"
          className="h-12 text-base"
          required
        />
        {error("description") && <p className="text-sm text-red-600">{error("description")}</p>}
      </div>

      <div className="space-y-2">
        <Label htmlFor="method">Payment method *</Label>
        <select
          id="method"
          name="method"
          defaultValue={value("method", "CASH")}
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
          {pending ? "Saving..." : "Save Expense"}
        </Button>
        <Link href={backHref} className="px-3 py-3 text-base text-gray-600 underline">
          Cancel
        </Link>
      </div>
    </form>
  );
}

