export const CM_PER_INCH = 2.54;

export function inchesToCm(inches: number): number {
  return Math.round(inches * CM_PER_INCH * 100) / 100;
}

export function cmToInches(cm: number): number {
  return Math.round((cm / CM_PER_INCH) * 100) / 100;
}

// Allowance added to the cutting length for the glued joint, in inches.
// Change this number if the factory uses a different allowance.
export const GLUE_FLAP_INCHES = 1;

// Standard carton (slotted box):
//   cutting length = 2 × (length + width) + glue flap
//   cutting width  = width + height
export function suggestCutting(
  length: number,
  width: number,
  height: number
): { cuttingLength: number; cuttingWidth: number } {
  return {
    cuttingLength: 2 * (length + width) + GLUE_FLAP_INCHES,
    cuttingWidth: width + height,
  };
}
