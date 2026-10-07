"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type {
  CustomerFieldName,
  CustomerFormState,
} from "@/validations/customer";

type Props = {
  action: (
    state: CustomerFormState,
    formData: FormData
  ) => Promise<CustomerFormState>;
  initial?: Partial<Record<CustomerFieldName, string>>;
  submitLabel: string;
};

const emptyState: CustomerFormState = {};

export function CustomerForm({ action, initial, submitLabel }: Props) {
  const [state, formAction, pending] = useActionState(action, emptyState);

  const value = (field: CustomerFieldName) =>
    state.values?.[field] ?? initial?.[field] ?? "";
  const error = (field: CustomerFieldName) => state.errors?.[field]?.[0];

  const textareaClass =
    "w-full rounded-md border border-input bg-transparent px-3 py-2 text-base outline-none focus-visible:ring-2 focus-visible:ring-blue-600";

  return (
    <form action={formAction} className="space-y-5">
      {state.message && (
        <p className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">
          {state.message}
        </p>
      )}

      <div className="space-y-2">
        <Label htmlFor="name">Customer name *</Label>
        <Input id="name" name="name" defaultValue={value("name")} className="h-12 text-base" required />
        {error("name") && <p className="text-sm text-red-600">{error("name")}</p>}
      </div>

      <div className="space-y-2">
        <Label htmlFor="companyName">Company name</Label>
        <Input id="companyName" name="companyName" defaultValue={value("companyName")} className="h-12 text-base" />
        {error("companyName") && <p className="text-sm text-red-600">{error("companyName")}</p>}
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="phone">Phone number</Label>
          <Input id="phone" name="phone" type="tel" defaultValue={value("phone")} className="h-12 text-base" />
          {error("phone") && <p className="text-sm text-red-600">{error("phone")}</p>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="whatsapp">WhatsApp number</Label>
          <Input id="whatsapp" name="whatsapp" type="tel" defaultValue={value("whatsapp")} className="h-12 text-base" />
          {error("whatsapp") && <p className="text-sm text-red-600">{error("whatsapp")}</p>}
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="address">Address</Label>
        <textarea id="address" name="address" rows={3} defaultValue={value("address")} className={textareaClass} />
        {error("address") && <p className="text-sm text-red-600">{error("address")}</p>}
      </div>

      <div className="space-y-2">
        <Label htmlFor="notes">Notes</Label>
        <textarea id="notes" name="notes" rows={3} defaultValue={value("notes")} className={textareaClass} />
        {error("notes") && <p className="text-sm text-red-600">{error("notes")}</p>}
      </div>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending} className="h-12 bg-blue-600 px-6 text-base hover:bg-blue-700">
          {pending ? "Saving..." : submitLabel}
        </Button>
        <Link href="/customers" className="px-3 py-3 text-base text-gray-600 underline">
          Cancel
        </Link>
      </div>
    </form>
  );
}

