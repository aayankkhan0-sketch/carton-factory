export function todayInKarachi(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function toDateOnly(value: string): Date {
  return new Date(value + "T00:00:00.000Z");
}

export function dateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function formatDate(date: Date): string {
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

// Days from "today" until the date. Negative means the date has passed.
export function dayDiff(date: Date, today: string): number {
  return Math.round((date.getTime() - toDateOnly(today).getTime()) / 86_400_000);
}
