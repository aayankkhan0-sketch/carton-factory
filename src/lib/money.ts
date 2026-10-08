export function formatPKR(amount: number): string {
  return "Rs. " + amount.toLocaleString("en-US");
}

type MoneyInput = string | number | { toString(): string };

// Money is calculated in paisa (whole numbers) so there are no rounding errors.
export function toCents(value: MoneyInput): number {
  return Math.round(Number(value.toString()) * 100);
}

export function lineTotalCents(quantity: number, rate: MoneyInput): number {
  return quantity * toCents(rate);
}

export function formatCents(cents: number): string {
  return (
    "Rs. " +
    (cents / 100).toLocaleString("en-US", {
      minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    })
  );
}
