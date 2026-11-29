"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { SimpleState } from "@/lib/orders";
import type { FactoryFieldName, FactoryFormState } from "@/validations/settings";

type SimpleAction = (state: SimpleState, formData: FormData) => Promise<SimpleState>;

const saveButton = "h-12 bg-blue-600 px-6 text-base hover:bg-blue-700";

function Message({ state }: { state: SimpleState }) {
  if (state.error) {
    return (
      <p className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">{state.error}</p>
    );
  }
  return null;
}

export function FactoryForm({
  action,
  initial,
}: {
  action: (state: FactoryFormState, formData: FormData) => Promise<FactoryFormState>;
  initial: { name: string; address: string; phone: string };
}) {
  const [state, formAction, pending] = useActionState(action, {} as FactoryFormState);

  const value = (field: FactoryFieldName) => state.values?.[field] ?? initial[field];
  const error = (field: FactoryFieldName) => state.errors?.[field];

  return (
    <form action={formAction} className="space-y-4">
      {state.message && (
        <p className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">{state.message}</p>
      )}
      {state.saved && <p className="text-sm font-medium text-green-700">Saved.</p>}

      <div className="space-y-2">
        <Label htmlFor="name">Factory name *</Label>
        <Input id="name" name="name" defaultValue={value("name")} className="h-12 text-base" required />
        {error("name") && <p className="text-sm text-red-600">{error("name")}</p>}
      </div>

      <div className="space-y-2">
        <Label htmlFor="address">Address</Label>
        <Input id="address" name="address" defaultValue={value("address")} className="h-12 text-base" />
        {error("address") && <p className="text-sm text-red-600">{error("address")}</p>}
      </div>

      <div className="space-y-2">
        <Label htmlFor="phone">Phone</Label>
        <Input
          id="phone"
          name="phone"
          type="tel"
          defaultValue={value("phone")}
          className="h-12 text-base"
        />
        {error("phone") && <p className="text-sm text-red-600">{error("phone")}</p>}
      </div>

      <Button type="submit" disabled={pending} className={saveButton}>
        {pending ? "Saving..." : "Save"}
      </Button>
    </form>
  );
}

export function StockRuleForm({ action, initial }: { action: SimpleAction; initial: boolean }) {
  const [state, formAction, pending] = useActionState(action, {} as SimpleState);

  return (
    <form action={formAction} className="space-y-4">
      <Message state={state} />
      {state.ok && <p className="text-sm font-medium text-green-700">Saved.</p>}

      <label className="flex items-start gap-3">
        <input
          type="checkbox"
          name="allowNegativeStock"
          defaultChecked={initial}
          className="mt-1 h-5 w-5"
        />
        <span>
          <span className="block text-base font-medium">Allow stock to go below zero</span>
          <span className="block text-sm text-gray-600">
            Leave this <strong>off</strong> (recommended). The software then refuses a Stock Out
            that is bigger than the stock you have, which catches typing mistakes. Turn it on only
            if you sometimes use material before recording its Stock In. Negative stock makes your
            numbers less reliable.
          </span>
        </span>
      </label>

      <Button type="submit" disabled={pending} className={saveButton}>
        {pending ? "Saving..." : "Save"}
      </Button>
    </form>
  );
}

export function DisplayNameForm({ action, initial }: { action: SimpleAction; initial: string }) {
  const [state, formAction, pending] = useActionState(action, {} as SimpleState);

  return (
    <form action={formAction} className="space-y-4">
      <Message state={state} />
      {state.ok && <p className="text-sm font-medium text-green-700">Saved.</p>}

      <div className="space-y-2">
        <Label htmlFor="fullName">Your name</Label>
        <Input
          id="fullName"
          name="fullName"
          defaultValue={initial}
          className="h-12 text-base"
          required
        />
        <p className="text-sm text-gray-500">
          This name is shown at the top of the page and in the history of orders, deliveries and
          payments.
        </p>
      </div>

      <Button type="submit" disabled={pending} className={saveButton}>
        {pending ? "Saving..." : "Save"}
      </Button>
    </form>
  );
}

export function PasswordForm({ action }: { action: SimpleAction }) {
  const [state, formAction, pending] = useActionState(action, {} as SimpleState);

  return (
    <form action={formAction} className="space-y-4">
      <Message state={state} />
      {state.ok && (
        <p className="rounded-lg bg-green-50 p-3 text-sm font-medium text-green-800">
          Password changed. Other devices that were logged in will be signed out.
        </p>
      )}

      <div className="space-y-2">
        <Label htmlFor="current">Current password</Label>
        <Input
          id="current"
          name="current"
          type="password"
          autoComplete="current-password"
          className="h-12 text-base"
          required
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="next">New password</Label>
        <Input
          id="next"
          name="next"
          type="password"
          autoComplete="new-password"
          className="h-12 text-base"
          required
        />
        <p className="text-sm text-gray-500">At least 10 characters, with letters and numbers.</p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="confirm">Type the new password again</Label>
        <Input
          id="confirm"
          name="confirm"
          type="password"
          autoComplete="new-password"
          className="h-12 text-base"
          required
        />
      </div>

      <Button type="submit" disabled={pending} className={saveButton}>
        {pending ? "Changing..." : "Change Password"}
      </Button>
    </form>
  );
}

