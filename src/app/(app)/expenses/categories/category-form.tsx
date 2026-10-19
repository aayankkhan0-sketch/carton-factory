"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { CategoryFormState } from "@/validations/expense";

type Props = {
  action: (state: CategoryFormState, formData: FormData) => Promise<CategoryFormState>;
};

export function CategoryForm({ action }: Props) {
  const [state, formAction, pending] = useActionState(action, {} as CategoryFormState);

  return (
    <form action={formAction} className="space-y-3">
      {state.error && (
        <p className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">{state.error}</p>
      )}
      {state.ok && <p className="text-sm font-medium text-green-700">Category added.</p>}
      <div className="flex flex-wrap gap-2">
        <Input
          name="name"
          defaultValue={state.value ?? ""}
          placeholder="e.g. Packing Material"
          maxLength={50}
          className="h-12 min-w-0 flex-1 text-base"
          required
        />
        <Button
          type="submit"
          disabled={pending}
          className="h-12 bg-blue-600 px-6 text-base hover:bg-blue-700"
        >
          {pending ? "Adding..." : "Add Category"}
        </Button>
      </div>
    </form>
  );
}

