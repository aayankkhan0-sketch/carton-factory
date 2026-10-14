"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

export function RefreshButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      onClick={() => startTransition(() => router.refresh())}
      disabled={pending}
      className="inline-flex h-11 items-center rounded-md border px-5 text-base font-medium hover:bg-gray-100 disabled:opacity-50"
    >
      {pending ? "Refreshing..." : "Refresh"}
    </button>
  );
}

