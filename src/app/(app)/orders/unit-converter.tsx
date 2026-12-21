"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { inchesToCm, cmToInches } from "@/lib/cutting";

export function UnitConverter() {
  const [inches, setInches] = useState("");
  const [cm, setCm] = useState("");

  function fromInches(value: string) {
    setInches(value);
    const n = Number(value);
    setCm(value.trim() !== "" && Number.isFinite(n) ? String(inchesToCm(n)) : "");
  }

  function fromCm(value: string) {
    setCm(value);
    const n = Number(value);
    setInches(value.trim() !== "" && Number.isFinite(n) ? String(cmToInches(n)) : "");
  }

  return (
    <details className="rounded-lg border bg-white p-3">
      <summary className="cursor-pointer text-sm font-medium">Inch ↔ cm converter</summary>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label htmlFor="conv-inches">Inches</Label>
          <Input
            id="conv-inches"
            value={inches}
            onChange={(e) => fromInches(e.target.value)}
            inputMode="decimal"
            className="h-12 text-base"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="conv-cm">Centimetres</Label>
          <Input
            id="conv-cm"
            value={cm}
            onChange={(e) => fromCm(e.target.value)}
            inputMode="decimal"
            className="h-12 text-base"
          />
        </div>
      </div>
      <p className="mt-2 text-sm text-gray-500">1 inch = 2.54 cm. Type in either box.</p>
    </details>
  );
}
