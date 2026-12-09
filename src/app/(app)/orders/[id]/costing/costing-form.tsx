"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { MaterialOption } from "@/lib/costing";
import type { CostingFormState } from "@/validations/costing";
import {
  CostingEditor,
  type MaterialLineState,
  type OtherLineState,
  type OutsourcedCost,
} from "../../costing-editor";

type Props = {
  action: (state: CostingFormState, formData: FormData) => Promise<CostingFormState>;
  materials: MaterialOption[];
  initialMaterials: MaterialLineState[];
  initialOthers: OtherLineState[];
  sellingCents: number;
  totalBoxes: number;
  outsourced: OutsourcedCost | null;
  backHref: string;
};

export function CostingForm({
  action,
  materials,
  initialMaterials,
  initialOthers,
  sellingCents,
  totalBoxes,
  outsourced,
  backHref,
}: Props) {
  const [state, formAction, pending] = useActionState(action, {} as CostingFormState);

  return (
    <form action={formAction} className="space-y-5">
      {state.message && (
        <p className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">{state.message}</p>
      )}

      <CostingEditor
        materials={materials}
        initialMaterials={initialMaterials}
        initialOthers={initialOthers}
        sellingCents={sellingCents}
        totalBoxes={totalBoxes}
        outsourced={outsourced}
        errors={state.costingErrors}
      />

      <div className="flex items-center gap-3">
        <Button
          type="submit"
          disabled={pending}
          className="h-12 bg-blue-600 px-6 text-base hover:bg-blue-700"
        >
          {pending ? "Saving..." : "Save Costing"}
        </Button>
        <Link href={backHref} className="px-3 py-3 text-base text-gray-600 underline">
          Cancel
        </Link>
      </div>
    </form>
  );
}
