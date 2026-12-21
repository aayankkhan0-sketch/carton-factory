"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { GLUE_FLAP_INCHES, suggestCutting } from "@/lib/cutting";
import type { Line } from "./order-form";

function positive(value: string | undefined): number | null {
  if (!value || !/^\d+(\.\d{1,2})?$/.test(value)) return null;
  const n = Number(value);
  return n > 0 ? n : null;
}

function format(n: number): string {
  return String(Math.round(n * 100) / 100);
}

export function CuttingFields({
  line,
  onChange,
}: {
  line: Line;
  onChange: (changes: Partial<Line>) => void;
}) {
  const length = positive(line.length);
  const width = positive(line.width);
  const height = positive(line.height);

  const suggestion =
    length !== null && width !== null && height !== null
      ? suggestCutting(length, width, height)
      : null;

  const cuttingWidth = positive(line.cuttingWidth);
  const roll = positive(line.rollWidth);
  const rollTooNarrow = cuttingWidth !== null && roll !== null && roll < cuttingWidth;

  return (
    <div className="space-y-3 rounded-lg bg-gray-50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">Cutting size and roll size (optional)</p>
        <button
          type="button"
          disabled={!suggestion}
          onClick={() =>
            suggestion &&
            onChange({
              cuttingLength: format(suggestion.cuttingLength),
              cuttingWidth: format(suggestion.cuttingWidth),
            })
          }
          className="inline-flex h-10 items-center rounded-md border bg-white px-4 text-sm font-medium hover:bg-gray-100 disabled:opacity-50"
        >
          Suggest cutting size
        </button>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="space-y-2">
          <Label>Cutting length (in)</Label>
          <Input
            value={line.cuttingLength ?? ""}
            onChange={(e) => onChange({ cuttingLength: e.target.value })}
            inputMode="decimal"
            className="h-12 text-base"
          />
        </div>
        <div className="space-y-2">
          <Label>Cutting width (in)</Label>
          <Input
            value={line.cuttingWidth ?? ""}
            onChange={(e) => onChange({ cuttingWidth: e.target.value })}
            inputMode="decimal"
            className="h-12 text-base"
          />
        </div>
        <div className="space-y-2">
          <Label>Roll size (in)</Label>
          <Input
            value={line.rollWidth ?? ""}
            onChange={(e) => onChange({ rollWidth: e.target.value })}
            inputMode="decimal"
            className="h-12 text-base"
          />
        </div>
      </div>

      {rollTooNarrow && (
        <p className="rounded-lg bg-yellow-50 p-2 text-sm text-yellow-800">
          The roll is narrower than the cutting width. Check the numbers.
        </p>
      )}

      {suggestion ? (
        <p className="text-sm text-gray-500">
          Standard carton: cutting length = 2 × (length + width) + {GLUE_FLAP_INCHES} in glue flap ={" "}
          {format(suggestion.cuttingLength)}; cutting width = width + height ={" "}
          {format(suggestion.cuttingWidth)}. The roll should be at least{" "}
          {format(suggestion.cuttingWidth)} in wide. Change any number if your factory works
          differently.
        </p>
      ) : (
        <p className="text-sm text-gray-500">
          Enter the length, width and height above to get a suggested cutting size.
        </p>
      )}
    </div>
  );
}
