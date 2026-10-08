"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import type { SimpleState } from "@/lib/orders";

type Props = {
  action: (state: SimpleState, formData: FormData) => Promise<SimpleState>;
  initialNotes: string;
  backHref: string;
};

export function NotesForm({ action, initialNotes, backHref }: Props) {
  const [state, formAction, pending] = useActionState(action, {} as SimpleState);

  return (
    <form action={formAction} className="space-y-4">
      {state.error && (
        <p className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">{state.error}</p>
      )}
      <div className="space-y-2">
        <Label htmlFor="notes">Notes</Label>
        <textarea
          id="notes"
          name="notes"
          rows={4}
          defaultValue={initialNotes}
          className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-base outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        />
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending} className="h-12 bg-blue-600 px-6 text-base hover:bg-blue-700">
          {pending ? "Saving..." : "Save Notes"}
        </Button>
        <Link href={backHref} className="px-3 py-3 text-base text-gray-600 underline">
          Cancel
        </Link>
      </div>
    </form>
  );
}

