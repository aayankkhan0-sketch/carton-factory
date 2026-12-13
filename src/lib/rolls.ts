export function formatRollNumber(rollNumber: number): string {
  return "RL-" + String(rollNumber).padStart(4, "0");
}

export type RollStatus = "IN_STOCK" | "PARTLY_USED" | "USED_UP" | "VOIDED";

export const ROLL_STATUS_LABELS: Record<RollStatus, string> = {
  IN_STOCK: "In stock",
  PARTLY_USED: "Partly used",
  USED_UP: "Used up",
  VOIDED: "Voided",
};

type Decimalish = { toString(): string };

function hundredths(value: Decimalish): number {
  return Math.round(Number(value.toString()) * 100);
}

type RollLike = {
  stockIn: { quantityChange: Decimalish; voidedAt: Date | null };
  usages: { transaction: { quantityChange: Decimalish; voidedAt: Date | null } }[];
};

export type RollSummary = {
  totalKg: number;
  usedKg: number;
  remainingKg: number;
  status: RollStatus;
};

// Total weight comes from the Stock In. Used weight is the sum of Stock Outs that are not voided.
export function summarizeRoll(roll: RollLike): RollSummary {
  const total = hundredths(roll.stockIn.quantityChange);
  const used = roll.usages.reduce(
    (sum, usage) =>
      usage.transaction.voidedAt ? sum : sum + Math.abs(hundredths(usage.transaction.quantityChange)),
    0
  );
  const voided = !!roll.stockIn.voidedAt;
  const remaining = voided ? 0 : Math.max(total - used, 0);

  const status: RollStatus = voided
    ? "VOIDED"
    : remaining <= 0
    ? "USED_UP"
    : used > 0
    ? "PARTLY_USED"
    : "IN_STOCK";

  return {
    totalKg: total / 100,
    usedKg: used / 100,
    remainingKg: remaining / 100,
    status,
  };
}
